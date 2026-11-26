import './snow.css'
import { SnowWorld } from './snow-physics'
import { screenPoint, openPalm, mouthOpen } from './snow-gestures'
import type { SnowHand, SnowPoint } from './snow-gestures'
import { SnowFog, WinterWardrobe } from './snow-effects'
import type { SnowTracker, SnowTrackingResult } from './snow-tracker'

document.title = 'Snow'
document.body.className = 'snow-body'
const base = import.meta.env.BASE_URL
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="snow-page" aria-label="Snow, 손끝으로 만나는 겨울">
  <video class="snow-video" autoplay playsinline muted aria-label="거울처럼 비치는 카메라 영상"></video>
  <div class="snow-vignette"></div>
  <canvas class="snow-canvas" aria-label="사람 윤곽 위로 쌓이는 눈과 손가락으로 그릴 수 있는 입김"></canvas>
  <header class="snow-heading"><small>A LITTLE WINTER / 09</small><h1>Snow</h1><p>구름을 콕. 나만의 겨울이 내려요.</p></header>
  <output class="snow-tracking" aria-live="polite">카메라 꺼짐</output>
  <section class="snow-controls" aria-label="Snow 사용 안내">
    <div class="snow-instructions"><span><b>☁️</b> 검지로 구름 콕</span><span><b>❄️</b> 몸 위에 쌓이는 눈</span><span><b>🌬️</b> 입김에 손끝 그림</span><span><b>🧤</b> 두 손 펴고 겨울 준비</span></div>
    <p id="snow-message">카메라를 켜고, 검지로 구름을 찔러 보세요.<br>눈이 내릴 때 입을 벌리면 김이 서리고, 손끝으로 그림을 그릴 수 있어요.</p>
    <button id="snow-start">카메라 시작</button><button id="snow-reset" class="snow-reset" aria-label="눈과 입김, 겨울 옷 초기화">다시 놀기</button><button id="snow-retry" class="snow-reset" hidden>효과 다시 준비</button>
  </section>
</main>`
const host = document.querySelector<HTMLElement>('.snow-page')!
const video = document.querySelector<HTMLVideoElement>('.snow-video')!
const canvas = document.querySelector<HTMLCanvasElement>('.snow-canvas')!
const ctx = canvas.getContext('2d', { alpha: true })!
const button = document.querySelector<HTMLButtonElement>('#snow-start')!
const status = document.querySelector<HTMLOutputElement>('.snow-tracking')!
const message = document.querySelector<HTMLElement>('#snow-message')!
const retryButton = document.querySelector<HTMLButtonElement>('#snow-retry')!
const world = new SnowWorld(), fog = new SnowFog(), wardrobe = new WinterWardrobe()
type Cloud = { x: number; y: number; width: number; height: number; phase: number; until: number; credit: number; pressed: boolean; element: HTMLButtonElement; active: boolean }
const clouds: Cloud[] = Array.from({ length: 5 }, (_, index) => {
  const element = document.createElement('button')
  element.className = 'snow-cloud'
  element.setAttribute('aria-label', `${index + 1}번 구름에서 눈 내리기`)
  element.innerHTML = `<picture><source srcset="${base}snow-cloud.webp" type="image/webp"><img src="${base}snow-cloud.png" alt="" draggable="false"></picture>`
  host.append(element)
  const cloud: Cloud = { x: 0, y: 0, width: 0, height: 0, phase: index * 2.1, until: 0, credit: 0, pressed: false, element, active: false }
  element.onclick = () => { cloud.until = performance.now() + 8000 }
  return cloud
})
let width = 1, height = 1, pixelRatio = 1, cropX = 1, cropY = 1
let active = false, starting = false, ready = false, busy = false, disposed = false
let generation = 0, worker: Worker | undefined, stream: MediaStream | undefined
let mainTracker: SnowTracker | undefined, trackingAttempt = 0
let compatibilityFallback: ((reason: unknown) => Promise<void>) | undefined
let canvasCapture = false
const frameCanvas = document.createElement('canvas')
const frameContext = frameCanvas.getContext('2d', { alpha: false })!
let lastFrame = -1, lastCapture = 0, handTime = 0, faceTime = 0, maskTime = 0
let hands: SnowHand[] = [], face: SnowPoint[] = [], jaw = 0
let timeout: ReturnType<typeof setTimeout> | undefined
let animationFrame = 0, lastTime = performance.now(), accumulator = 0
let overlayVisible = false
let palmsSince = 0
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
function setStatus(text: string) { if (status.textContent !== text) status.textContent = text }
function resize() {
  width = host.clientWidth; height = host.clientHeight
  pixelRatio = Math.min(devicePixelRatio || 1, 1.5)
  canvas.width = Math.round(width * pixelRatio); canvas.height = Math.round(height * pixelRatio)
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  const screenAspect = width / height, videoAspect = (video.videoWidth || 1280) / (video.videoHeight || 720)
  cropX = Math.min(1, screenAspect / videoAspect); cropY = Math.min(1, videoAspect / screenAspect)
  world.resize(width, height); fog.resize(width, height)
  clouds.forEach((cloud, index) => {
    cloud.width = Math.min(300, Math.max(110, width * (.19 + (index % 2) * .025)))
    cloud.height = cloud.width * .73
    cloud.element.style.width = `${cloud.width}px`; cloud.element.style.height = `${cloud.height}px`
  })
  hands = []; face = []
}
window.addEventListener('resize', resize)
video.addEventListener('loadedmetadata', resize)
resize()

function reset() {
  world.particles.length = 0; fog.clear(); wardrobe.enabled = false; palmsSince = 0
  for (const cloud of clouds) { cloud.until = 0; cloud.credit = 0 }
}
document.querySelector<HTMLButtonElement>('#snow-reset')!.onclick = reset
function stop() {
  generation++; clearTimeout(timeout); timeout = undefined
  trackingAttempt++; mainTracker?.close(); mainTracker = undefined
  compatibilityFallback = undefined
  active = false; ready = false; busy = false
  worker?.terminate(); worker = undefined
  stream?.getTracks().forEach(track => track.stop()); stream = undefined
  video.pause(); video.srcObject = null
  hands = []; face = []; world.collider.valid = false
  host.classList.remove('live', 'ready')
  button.textContent = '카메라 시작'; setStatus('카메라 꺼짐')
  reset()
  retryButton.hidden = true
}
function fail(text: string, detail?: unknown) {
  if (detail) console.error('[Snow]', detail)
  stop(); message.textContent = text; setStatus('다시 시도 필요')
}
function receive(data: SnowTrackingResult) {
  const now = performance.now()
  const next: SnowHand[] = []
  for (let h = 0; h < data.hands.length / 42; h++) {
    const label = data.labels[h] || String(h), old = hands.find(hand => hand.label === label)
    const points: SnowPoint[] = []
    for (let i = 0; i < 21; i++) {
      const p = screenPoint(data.hands[h * 42 + i * 2], data.hands[h * 42 + i * 2 + 1], width, height, cropX, cropY)
      if (old) { p.x = old.points[i].x * .22 + p.x * .78; p.y = old.points[i].y * .22 + p.y * .78 }
      points.push(p)
    }
    next.push({ points, label, open: openPalm(points) })
  }
  hands = next; handTime = now
  if (data.face !== undefined) {
    const features: SnowPoint[] = []
    for (let i = 0; i < data.face.length; i += 2) {
      const p = screenPoint(data.face[i], data.face[i + 1], width, height, cropX, cropY)
      if (face.length === data.face.length / 2) { const old = face[i / 2]; p.x = old.x * .25 + p.x * .75; p.y = old.y * .25 + p.y * .75 }
      features.push(p)
    }
    face = features; jaw = data.jaw || 0; faceTime = now
  }
  if (data.mask && data.maskWidth && data.maskHeight) {
    world.collider.update(data.mask, data.maskWidth, data.maskHeight, cropX, cropY)
    maskTime = now
  }
  if (data.collider && world.collider.accept(data.collider)) maskTime = now
  const bothOpen = hands.length === 2 && hands.every(hand => hand.open)
  if (bothOpen) { if (!palmsSince) palmsSince = now; if (now - palmsSince > 180) wardrobe.enabled = true }
  else palmsSince = 0
  setStatus(`손 ${hands.length} / 2 · ${world.collider.valid ? '사람 윤곽 인식' : '카메라에 몸을 비춰 주세요'}`)
}
function trackingReady() {
  clearTimeout(timeout); timeout = undefined
  ready = true; busy = false; host.classList.add('ready'); retryButton.hidden = true
  message.textContent = '검지로 구름 콕 · 눈이 내릴 때 입을 벌려 입김 만들기 · 양손을 펴면 모자와 장갑'
  setStatus('손과 사람 윤곽 찾는 중')
}
function trackingFailed(detail: unknown) {
  console.error('[Snow] Tracking unavailable:', detail)
  clearTimeout(timeout); timeout = undefined
  worker?.terminate(); worker = undefined
  mainTracker?.close(); mainTracker = undefined
  trackingAttempt++; ready = false; busy = false
  compatibilityFallback = undefined
  hands = []; face = []; world.collider.valid = false; host.classList.remove('ready')
  // Tracking failure must not revoke an otherwise working camera stream.
  message.textContent = '카메라는 켜져 있어요. 효과를 다시 준비해 주세요. 인앱에서 계속 실패하면 Safari 또는 Chrome에서 열어 주세요.'
  setStatus('인식 다시 준비 필요'); retryButton.hidden = false
}
function prepareTracking() {
  clearTimeout(timeout); worker?.terminate(); worker = undefined
  mainTracker?.close(); mainTracker = undefined
  ready = false; busy = false; retryButton.hidden = true; host.classList.remove('ready')
  const attempt = ++trackingAttempt, token = generation
  let fallingBack = false
  const current = () => active && attempt === trackingAttempt && token === generation
  const fallback = async (reason: unknown) => {
    if (!current() || fallingBack) return
    fallingBack = true; ready = false; busy = false
    console.warn('[Snow] Trying browser compatibility tracking:', reason)
    worker?.terminate(); worker = undefined; clearTimeout(timeout)
    timeout = setTimeout(() => { if (current()) trackingFailed('Compatibility initialization timed out') }, 90000)
    let tracker: SnowTracker | undefined
    try {
      const { SnowTracker } = await import('./snow-tracker')
      if (!current()) return
      tracker = new SnowTracker(); mainTracker = tracker
      await tracker.init(new URL(base, location.href).href, text => { if (current()) message.textContent = text })
      if (!current()) { tracker.close(); return }
      trackingReady()
    } catch (error) { tracker?.close(); if (current()) trackingFailed(error) }
  }
  compatibilityFallback = fallback
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    void fallback('Worker canvas or ImageBitmap unavailable'); return
  }
  try {
    const instance = new Worker(new URL('./snow-tracking.worker.ts', import.meta.url), { type: 'module' })
    worker = instance
    timeout = setTimeout(() => { if (current()) void fallback('Worker initialization timed out') }, 90000)
    instance.onmessage = ({ data }) => {
      if (!current() || worker !== instance) return
      if (data.type === 'progress') message.textContent = data.message
      else if (data.type === 'ready') trackingReady()
      else if (data.type === 'tracking') { busy = false; if (!document.hidden) receive(data) }
      else void fallback(data.message)
    }
    instance.onerror = event => { event.preventDefault(); if (current()) void fallback(event.message) }
    instance.onmessageerror = () => { if (current()) void fallback('Worker message transfer failed') }
    instance.postMessage({ type: 'init', base: new URL(base, location.href).href })
  } catch (error) { void fallback(error) }
}
retryButton.onclick = prepareTracking
button.onclick = async () => {
  if (active) { stop(); message.textContent = '다시 카메라를 켜면 새로운 겨울이 시작돼요.'; return }
  if (starting) return
  starting = true; button.disabled = true
  const token = ++generation
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('Camera requires localhost or HTTPS')
    message.textContent = '카메라를 준비하고 있어요…'
    const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
    if (token !== generation) { acquired.getTracks().forEach(track => track.stop()); return }
    stream = acquired; video.srcObject = stream; await video.play()
    if (token !== generation) return
    active = true; host.classList.add('live'); resize()
    lastFrame = -1; lastCapture = 0; button.textContent = '카메라 끄기'; setStatus('겨울 준비 중')
    prepareTracking()
    for (const track of stream.getVideoTracks()) track.onended = () => { if (token === generation) fail('카메라 연결이 끊겼어요. 다시 연결한 뒤 시작해 주세요.') }
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    fail(name === 'NotAllowedError' ? '카메라 사용을 허용한 뒤 다시 시작해 주세요. 인앱에서 권한을 허용할 수 없으면 Safari 또는 Chrome에서 열어 주세요.' : name === 'NotFoundError' ? '연결된 카메라가 없어요. 카메라를 연결해 주세요.' : '카메라를 켜지 못했어요. HTTPS 또는 localhost에서 카메라 연결과 사용 권한을 확인해 주세요.', error)
  } finally { starting = false; button.disabled = false }
}

async function capture(time: number) {
  const token = generation, attempt = trackingAttempt
  busy = true; lastCapture = time; lastFrame = video.currentTime
  let frame: ImageBitmap | undefined
  try {
    // All models see the same uncropped frame; the renderer and collider share
    // one mirrored object-fit-cover mapping. No inference backlog is queued.
    if (mainTracker || canvasCapture) {
      const h = Math.max(1, Math.round(640 * video.videoHeight / video.videoWidth))
      if (frameCanvas.width !== 640 || frameCanvas.height !== h) { frameCanvas.width = 640; frameCanvas.height = h }
      frameContext.drawImage(video, 0, 0, 640, h)
    }
    if (mainTracker) {
      const result = await mainTracker.detect(frameCanvas, time, true)
      if (token === generation && attempt === trackingAttempt) { busy = false; if (!document.hidden) receive(result) }
      return
    }
    if (canvasCapture) frame = await createImageBitmap(frameCanvas)
    else {
      try { frame = await createImageBitmap(video, { resizeWidth: 640, resizeHeight: Math.max(1, Math.round(640 * video.videoHeight / video.videoWidth)) }) }
      catch {
        // Some WebViews accept canvas bitmaps but reject video/resize options.
        canvasCapture = true; busy = false; return
      }
    }
    if (token !== generation || attempt !== trackingAttempt || !worker || document.hidden) {
      frame.close(); if (token === generation && attempt === trackingAttempt) busy = false; return
    }
    worker.postMessage({ type: 'frame', frame, time, viewport: { width, height, cropX, cropY } }, [frame])
    frame = undefined // ownership transferred to the worker
  } catch (error) {
    frame?.close()
    if (token === generation && attempt === trackingAttempt) {
      if (worker && compatibilityFallback) void compatibilityFallback(error)
      else trackingFailed(error)
    }
  }
}

const cloudAnchors = [[.14, .31], [.37, .20], [.63, .32], [.85, .18], [.83, .49]]
function updateClouds(time: number, dt: number) {
  for (let i = 0; i < clouds.length; i++) {
    const cloud = clouds[i], [ax, ay] = cloudAnchors[i]
    const drift = reducedMotion ? 0 : Math.sin(time * .00015 + cloud.phase) * Math.min(35, width * .025)
    const bob = reducedMotion ? 0 : Math.sin(time * .00032 + cloud.phase) * 12
    cloud.x = Math.max(cloud.width * .5, Math.min(width - cloud.width * .5, width * ax + drift))
    cloud.y = height * ay + bob
    cloud.element.style.transform = `translate3d(${cloud.x - cloud.width / 2}px,${cloud.y - cloud.height / 2}px,0)`
    const pressed = hands.some(hand => {
      const p = hand.points[8]
      return ((p.x - cloud.x) / (cloud.width * .43)) ** 2 + ((p.y - cloud.y) / (cloud.height * .39)) ** 2 < 1
    })
    if (pressed && !cloud.pressed) cloud.until = time + 8000
    cloud.pressed = pressed
    const snowing = time < cloud.until
    if (cloud.active !== snowing) { cloud.element.classList.toggle('snowing', snowing); cloud.active = snowing }
    if (snowing) {
      cloud.credit += dt * 48
      while (cloud.credit >= 1) { world.emit(cloud.x + (Math.random() - .5) * cloud.width * .75, cloud.y + cloud.height * .27, 1); cloud.credit-- }
    } else cloud.credit = 0
  }
}
function animate(time: number) {
  animationFrame = 0
  if (disposed || document.hidden) return
  const dt = Math.min(.05, Math.max(0, (time - lastTime) / 1000)); lastTime = time
  if (active && ready && busy && time - lastCapture > 8000) {
    if (worker && compatibilityFallback) void compatibilityFallback('Worker inference timed out')
    else trackingFailed('Inference timed out')
  }
  if (active && ready && !busy && video.readyState >= 2 && time - lastCapture >= 50 && video.currentTime !== lastFrame) void capture(time)
  if (time - handTime > 650) hands = []
  if (time - faceTime > 700) face = []
  if (time - maskTime > 1000) world.collider.valid = false
  updateClouds(time, dt)
  accumulator += dt
  while (accumulator >= 1 / 60) { world.step(1 / 60); accumulator -= 1 / 60 }
  const snowing = clouds.some(cloud => cloud.active) || world.particles.some(p => !p.settled)
  const breathe = snowing && face.length >= 9 && mouthOpen(face, jaw)
  const mouth = breathe ? { x: (face[4].x + face[5].x) / 2, y: (face[4].y + face[5].y) / 2 } : undefined
  fog.step(dt, mouth, face.length >= 9 ? Math.hypot(face[6].x - face[7].x, face[6].y - face[7].y) : 30, hands)
  const visible = world.particles.length > 0 || fog.visible || (wardrobe.enabled && (face.length > 0 || hands.length > 0))
  if (!visible) {
    if (overlayVisible) ctx.clearRect(0, 0, width, height)
    overlayVisible = false
    animationFrame = requestAnimationFrame(animate)
    return
  }
  overlayVisible = true
  ctx.clearRect(0, 0, width, height)
  if (active) fog.draw(ctx, video, cropX, cropY, time)
  // Batch snow into opacity groups; no per-flake shadows or DOM elements.
  for (let group = 0; group < 3; group++) {
    ctx.fillStyle = ['#e5f3ffd0', '#f3faffeb', '#fff'][group]
    ctx.beginPath()
    for (const particle of world.particles) {
      if (Math.min(2, Math.floor((particle.opacity - .65) / .12)) !== group) continue
      const fade = Math.min(1, (80 - particle.age) / 4)
      const radius = particle.radius * Math.max(0, fade)
      ctx.moveTo(particle.x + radius, particle.y); ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2)
    }
    ctx.fill()
  }
  wardrobe.draw(ctx, face, hands)
  animationFrame = requestAnimationFrame(animate)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(animationFrame); animationFrame = 0
    if (active) { video.pause(); stream?.getVideoTracks().forEach(track => { track.enabled = false }) }
  }
  else {
    if (active) {
      stream?.getVideoTracks().forEach(track => { track.enabled = true })
      void video.play().catch(error => { if (active) fail('카메라 재생을 다시 시작해 주세요.', error) })
    }
    hands = []; face = []; world.collider.valid = false; lastTime = performance.now(); accumulator = 0
    if (!animationFrame && !disposed) animationFrame = requestAnimationFrame(animate)
  }
})
animationFrame = requestAnimationFrame(animate)
window.addEventListener('pagehide', () => {
  disposed = true; stop(); cancelAnimationFrame(animationFrame)
  window.removeEventListener('resize', resize)
})
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    disposed = false; lastTime = performance.now(); accumulator = 0
    window.addEventListener('resize', resize); resize()
    animationFrame = requestAnimationFrame(animate)
  }
})
