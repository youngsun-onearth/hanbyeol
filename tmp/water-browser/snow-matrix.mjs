import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const url = process.env.SNOW_URL || 'http://localhost:5177/?page=snow'
async function ready(page) {
  await page.waitForFunction(() => /손 [0-2] \/ 2/.test(document.querySelector('.snow-tracking')?.textContent || ''), { timeout: 90000 })
  assert.equal(await page.locator('#snow-start').innerText(), '카메라 끄기')
  assert.ok(await page.locator('.snow-video').evaluate(v => v.srcObject.active && !v.paused))
}
async function scenario(name, setup, mobile = false) {
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile })
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  try {
    await setup?.(page)
    await page.goto(url)
    await page.locator('#snow-start').click()
    await ready(page)
    await page.locator('.snow-cloud').nth(1).click({ force: true })
    await page.waitForTimeout(2000)
    assert.equal(await page.locator('.snow-cloud.snowing').count(), 1)
    await page.screenshot({ path: `tmp/snow-${name}.png` })
    await page.locator('#snow-start').click()
    assert.equal(await page.locator('.snow-tracking').innerText(), '카메라 꺼짐')
    await page.locator('#snow-start').click(); await ready(page)
    await page.waitForTimeout(1500)
    assert.deepEqual(errors, [])
    console.log('PASS:', name, 'start / recognition / snow / stop / restart')
  } finally { await context.close() }
}
try {
  await scenario('desktop-worker')
  await scenario('mobile-worker', undefined, true)
  await scenario('worker-blocked-fallback', p => p.addInitScript(() => { window.Worker = class { constructor() { throw Error('Worker disabled by WebView') } } }))
  await scenario('bitmap-unavailable-fallback', p => p.addInitScript(() => { window.createImageBitmap = undefined }), true)
  const page = await browser.newPage()
  try {
    let blocked = true
    await page.route('**/face_landmarker.task', route => blocked ? route.abort() : route.continue())
    await page.goto(url); await page.locator('#snow-start').click()
    await page.locator('#snow-retry').waitFor({ state: 'visible', timeout: 90000 })
    assert.equal(await page.locator('#snow-start').innerText(), '카메라 끄기')
    assert.ok(await page.locator('.snow-video').evaluate(v => v.srcObject.active && !v.paused))
    blocked = false
    await page.locator('#snow-retry').click(); await ready(page)
    console.log('PASS: failed model keeps camera active; retry recovers')
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    assert.ok(await page.locator('.snow-video').evaluate(v => v.paused && !v.srcObject.getVideoTracks()[0].enabled))
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await ready(page)
    console.log('PASS: background camera suspension / foreground recovery')
  } finally { await page.close() }
} finally { await browser.close() }
