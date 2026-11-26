import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.log('pageerror', e.message) })
  page.on('console', m => { if (m.type() === 'error' && !/404|^INFO:/.test(m.text())) { errors.push(m.text()); console.log('error', m.text()) } })
  await page.goto(process.env.MAMMA_URL || 'http://localhost:5173/?page=mamma')
  await page.locator('.mamma-stage canvas').waitFor()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'tmp/mamma-preview.png' })
  await page.locator('#mamma-start').click()
  await page.waitForFunction(() => document.querySelector('.mamma-page').classList.contains('ready'), { timeout: 60000 })
  assert.equal(await page.locator('#mamma-start').innerText(), '카메라 끄기')
  await page.waitForTimeout(2500)
  await page.locator('#mamma-start').click()
  await page.locator('#mamma-start').click()
  await page.waitForFunction(() => document.querySelector('.mamma-page').classList.contains('ready'), { timeout: 60000 })
  assert.deepEqual(errors, [])
  console.log('PASS: 3D render, camera, recognition, stop, cached restart; no browser/shader errors')
} finally { await browser.close() }
