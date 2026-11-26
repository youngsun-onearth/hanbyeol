import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true })
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:5177/?page=snow')
  const result = await page.evaluate(async () => {
    const { SnowFog, WinterWardrobe } = await import('/src/snow-effects.ts')
    const fog = new SnowFog(); fog.resize(640, 480)
    const alpha = (x, y) => fog.mask.getContext('2d').getImageData(Math.round(x * fog.scale), Math.round(y * fog.scale), 1, 1).data[3] * fog.fade
    for (let i = 0; i < 120; i++) fog.step(1 / 60, { x: 300, y: 250 }, 55, [])
    const frosted = alpha(300, 235), beforeFade = alpha(300, 205)
    const points = Array.from({ length: 21 }, () => ({ x: 250, y: 235 }))
    fog.step(0, undefined, 0, [{ label: 'Left', points }])
    points[8] = { x: 350, y: 235 }
    fog.step(0, undefined, 0, [{ label: 'Left', points }])
    const wiped = alpha(300, 235)
    for (let i = 0; i < 420; i++) fog.step(1 / 60, undefined, 0, [])
    const faded = alpha(300, 205)
    const filter = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'filter')
    const rounded = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'roundRect')
    delete CanvasRenderingContext2D.prototype.filter
    delete CanvasRenderingContext2D.prototype.roundRect
    try {
      const fallbackFog = new SnowFog(); fallbackFog.resize(640, 480)
      fallbackFog.step(1 / 30, { x: 300, y: 250 }, 55, [])
      const source = document.createElement('canvas'); source.width = 640; source.height = 480
      const sourceCtx = source.getContext('2d'); sourceCtx.fillStyle = '#456b92'; sourceCtx.fillRect(0, 0, 640, 480)
      Object.assign(source, { readyState: 2, videoWidth: 640, videoHeight: 480 })
      const target = document.createElement('canvas'); target.width = 640; target.height = 480
      fallbackFog.draw(target.getContext('2d'), source, 1, 1, 1000)
      const wardrobe = new WinterWardrobe(); wardrobe.enabled = true
      const face = [{ x: 320, y: 180 }, { x: 320, y: 320 }, { x: 250, y: 240 }, { x: 390, y: 240 }, { x: 315, y: 270 }, { x: 325, y: 280 }, { x: 290, y: 275 }, { x: 350, y: 275 }, { x: 320, y: 250 }]
      const handPoints = Array.from({ length: 21 }, () => ({ x: 130, y: 280 }))
      handPoints[0] = { x: 130, y: 340 }; handPoints[9] = { x: 130, y: 285 }
      wardrobe.draw(target.getContext('2d'), face, [{ points: handPoints, label: 'Left', open: true }])
      const pixels = target.getContext('2d').getImageData(0, 0, 640, 480).data
      let redPixels = 0
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > pixels[i + 1] * 1.4 && pixels[i] > pixels[i + 2] * 1.4) redPixels++
      return { frosted, wiped, beforeFade, faded, legacyBlur: fallbackFog.nativeBlur === false, redPixels }
    } finally {
      if (filter) Object.defineProperty(CanvasRenderingContext2D.prototype, 'filter', filter)
      if (rounded) Object.defineProperty(CanvasRenderingContext2D.prototype, 'roundRect', rounded)
    }
  })
  assert.ok(result.frosted > 100)
  assert.equal(result.wiped, 0)
  assert.ok(result.faded < result.beforeFade * .4)
  assert.ok(result.legacyBlur)
  assert.ok(result.redPixels > 2000)
  console.log('PASS: real canvas fog / continuous finger erasure / decay / missing filter+roundRect fallback / red winter clothes', result)
} finally { await browser.close() }
