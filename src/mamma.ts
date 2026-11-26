import './mamma.css'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createDough } from './dough-mesh'
import { createPizzaToppings } from './pizza-toppings'
import { PizzaCompletion, moustachePose } from './pizza-completion'
import { DoughToss } from './dough-toss'
import { DoughHands, DoughSimulation } from './dough-physics'
import type { DoughHandInput } from './dough-physics'
import type { MammaTracker, MammaPacket } from './mamma-tracker'

function mountMamma() {
document.title = 'Mamma Mia!'
document.body.className = 'mamma-body'
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="mamma-page" aria-label="Mamma Mia! 손으로 빚는 피자 도우" data-mode="idle">
  <video class="mamma-video" playsinline muted autoplay aria-label="좌우 반전 카메라 영상"></video>
  <div class="mamma-shade"></div><div class="mamma-stage" aria-label="손동작을 따라 늘어나고 회전하는 3D 피자 도우"></div>
  <header class="mamma-heading"><small>FATTO A MANO · MADE BY YOU / 10</small><h1>Mamma Mia!</h1></header>
  <output class="mamma-status" aria-live="polite">카메라 꺼짐</output>
  <span class="mamma-hand" aria-hidden="true"></span><span class="mamma-hand" aria-hidden="true"></span>
  <img class="mamma-moustache" src="${import.meta.env.BASE_URL}mamma-moustache.webp" alt="" aria-hidden="true" draggable="false">
  <section class="mamma-controls" aria-label="도우 조작 안내"><p id="mamma-guide">양손을 펼쳐 도우 늘리기<br>엄지와 검지로 흔들어 회전 · 입 벌려 점프 · OK 사인이면 완성</p>
    <button id="mamma-start">카메라 시작</button><button id="mamma-reset" class="mamma-reset">처음으로</button><button id="mamma-retry" class="mamma-retry" hidden>손 인식 다시 준비</button>
  </section>
</main>`
const host = document.querySelector<HTMLElement>('.mamma-page')!
const video = document.querySelector<HTMLVideoElement>('.mamma-video')!
const stage = document.querySelector<HTMLElement>('.mamma-stage')!
const button = document.querySelector<HTMLButtonElement>('#mamma-start')!
const retry = document.querySelector<HTMLButtonElement>('#mamma-retry')!
const guide = document.querySelector<HTMLElement>('#mamma-guide')!
const status = document.querySelector<HTMLOutputElement>('.mamma-status')!
const markers = [...document.querySelectorAll<HTMLElement>('.mamma-hand')]
const moustache = document.querySelector<HTMLImageElement>('.mamma-moustache')!
const completion = new PizzaCompletion()
const toss = new DoughToss()
let mouth: number | undefined, mouthSeen = -Infinity
const needsFace = () => completion.phase !== 'raw' || simulation.mode === 'spin' || Math.abs(simulation.angularSpeed) > .7
let faceTarget: ReturnType<typeof moustachePose>, facePose: ReturnType<typeof moustachePose>, faceSeen = -Infinity
let faceFailed = false
const hands = new DoughHands(), simulation = new DoughSimulation()
const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera(-5, 5, 3.5, -3.5, .1, 40)
camera.position.z = 12
let renderer: THREE.WebGLRenderer
try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }) }
catch (error) {
  button.disabled = true
  status.textContent = '3D 표시 지원 확인'
  guide.textContent = '3D 도우를 표시할 수 없습니다. 그래픽 가속을 켜거나 최신 Safari, Chrome 또는 Edge에서 열어 주세요.'
  console.warn('[Mamma Mia!] WebGL2 unavailable:', error)
  return
}
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65))
renderer.setClearColor(0x000000, 0)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = .96
stage.append(renderer.domElement)
const room = new RoomEnvironment(), pmrem = new THREE.PMREMGenerator(renderer)
const environment = pmrem.fromScene(room, .045)
scene.environment = environment.texture
room.dispose(); pmrem.dispose()
scene.environmentIntensity = .28
scene.add(new THREE.HemisphereLight(0xfff4e2, 0x493b31, .65))
const key = new THREE.DirectionalLight(0xfff3dd, 2.2); key.position.set(-5, 4, 3); scene.add(key)
const fill = new THREE.DirectionalLight(0xe3ecff, .35); fill.position.set(4, -1, 4); scene.add(fill)
const rim = new THREE.DirectionalLight(0xffe9c6, .8); rim.position.set(1, 4, -3); scene.add(rim)
const dough = createDough(); scene.add(dough.mesh)
const toppings = createPizzaToppings(); dough.mesh.add(toppings.group)
const rawColor = dough.mesh.material.color.clone(), bakedColor = new THREE.Color('#e7b77e')
let width = 1, height = 1, aspect = 1, cropX = 1, cropY = 1, modelScale = 1
let active = false, ready = false, starting = false, busy = false, disposed = false
let generation = 0, attempt = 0, worker: Worker | undefined, mainTracker: MammaTracker | undefined
let stream: MediaStream | undefined, timeout: ReturnType<typeof setTimeout> | undefined
let fallback: ((reason: unknown) => Promise<void>) | undefined
let lastCapture = 0, lastVideoTime = -1, canvasCapture = false
let lastTime = performance.now(), frameId = 0
const captureCanvas = document.createElement('canvas')
const captureContext = captureCanvas.getContext('2d', { alpha: false })!
const base = new URL(import.meta.env.BASE_URL, location.href).href
function say(text: string) { if (status.textContent !== text) status.textContent = text }
function resize() {
  width = host.clientWidth; height = host.clientHeight; aspect = width / height
  camera.left = -3.5 * aspect; camera.right = 3.5 * aspect; camera.updateProjectionMatrix()
  renderer.setSize(width, height)
  modelScale = Math.min(width * .24, height * .28) / height * 7 / 1.85
  const videoAspect = (video.videoWidth || 1280) / (video.videoHeight || 720)
  cropX = Math.min(1, aspect / videoAspect); cropY = Math.min(1, videoAspect / aspect)
  hands.clear()
  faceTarget = facePose = undefined; faceSeen = -Infinity
  mouth = undefined; mouthSeen = -Infinity
}
window.addEventListener('resize', resize); video.addEventListener('loadedmetadata', resize); resize()
document.querySelector<HTMLButtonElement>('#mamma-reset')!.onclick = () => { simulation.reset(); hands.clear(); completion.reset(); toss.reset(); mouth = undefined; mouthSeen = -Infinity; faceTarget = facePose = undefined; faceSeen = -Infinity; host.dataset.pizza = 'raw' }
function stop() {
  generation++; attempt++; clearTimeout(timeout); timeout = undefined
  active = false; ready = false; busy = false
  worker?.terminate(); worker = undefined; mainTracker?.close(); mainTracker = undefined; fallback = undefined
  stream?.getTracks().forEach(track => { track.onended = null; track.stop() }); stream = undefined
  video.pause(); video.srcObject = null; hands.clear()
  toss.reset(); mouth = undefined; mouthSeen = -Infinity
  faceTarget = facePose = undefined; faceSeen = -Infinity; moustache.classList.remove('seen')
  host.classList.remove('live', 'ready'); retry.hidden = true; button.textContent = '카메라 시작'; say('카메라 꺼짐')
}
function trackingError(error: unknown) {
  console.error('[Mamma Mia!] Hand tracking:', error)
  clearTimeout(timeout); timeout = undefined; worker?.terminate(); worker = undefined
  mainTracker?.close(); mainTracker = undefined; attempt++; ready = false; busy = false; hands.clear()
  host.classList.remove('ready'); retry.hidden = false
  const message = error instanceof Error ? error.message : String(error)
  guide.textContent = /WebGL|canvas|activeTexture|context/i.test(message)
    ? '손 인식용 그래픽 처리를 시작하지 못했어요. Chrome 또는 Edge에서 그래픽 가속을 켜고 다시 준비해 주세요. 카메라는 계속 켜져 있어요.'
    : /fetch|network|import|load|mime|certificate/i.test(message)
      ? '손 인식 파일을 불러오지 못했어요. HTTPS 인증서와 연결을 확인한 뒤 다시 준비해 주세요. 카메라는 계속 켜져 있어요.'
      : '카메라는 켜져 있어요. 손 인식을 다시 준비해 주세요. 계속 실패하면 최신 Chrome, Edge 또는 Safari에서 열어 주세요.'
  say('손 인식 다시 준비 필요')
}
function trackingReady() {
  clearTimeout(timeout); timeout = undefined; ready = true; busy = false; retry.hidden = true; host.classList.add('ready')
  guide.textContent = '양손 펴서 늘리기 · 엄지와 검지로 흔들어 회전 · 입 벌려 점프 · 엄지와 검지로 OK 사인을 만들어 잠시 유지'
  say('양손을 비춰 주세요')
}
function receive(packet: MammaPacket) {
  if (packet.face !== undefined) { mouth = packet.mouth; mouthSeen = performance.now() }
  if (packet.face !== undefined) {
    const points = []
    for (let i = 0; i < packet.face.length; i += 3) points.push({ x: (.5 - packet.face[i]) / cropX + .5, y: (packet.face[i+1] - .5) / cropY + .5, z: packet.face[i+2] })
    faceTarget = moustachePose(points, width, height)
    if (faceTarget) faceSeen = performance.now()
  }
  faceFailed = !!packet.faceError
  if (faceFailed) retry.hidden = false
  const input: DoughHandInput[] = []
  for (let h = 0; h < packet.landmarks.length / 63; h++) {
    const hand: DoughHandInput = { label: packet.labels[h] || String(h), landmarks: [], world: [] }
    for (let i = 0; i < 21; i++) {
      const offset = h * 63 + i * 3, p = packet.landmarks
      hand.landmarks.push({ x: (.5 - p[offset]) / cropX + .5, y: (p[offset + 1] - .5) / cropY + .5, z: p[offset + 2] })
      if (packet.world.length === packet.landmarks.length) hand.world!.push({ x: packet.world[offset], y: packet.world[offset + 1], z: packet.world[offset + 2] })
    }
    input.push(hand)
  }
  hands.update(input, performance.now() / 1000, aspect)
}
function prepare() {
  worker?.terminate(); worker = undefined; mainTracker?.close(); mainTracker = undefined; clearTimeout(timeout)
  ready = false; busy = false; retry.hidden = true
  const token = generation, run = ++attempt
  const current = () => active && token === generation && run === attempt
  let switching = false
  fallback = async reason => {
    if (!current() || switching) return
    switching = true; ready = false; busy = false; worker?.terminate(); worker = undefined; clearTimeout(timeout)
    console.warn('[Mamma Mia!] Browser compatibility tracking:', reason)
    timeout = setTimeout(() => { if (current()) trackingError('Initialization timed out') }, 60000)
    let tracker: MammaTracker | undefined
    try {
      const { MammaTracker } = await import('./mamma-tracker')
      if (!current()) return
      tracker = new MammaTracker(); mainTracker = tracker; await tracker.init(base)
      if (!current()) { tracker.close(); return }
      trackingReady()
    } catch (error) { tracker?.close(); if (current()) trackingError(error) }
  }
  guide.textContent = '카메라에 양손을 비춰 주세요. 손 움직임을 준비하고 있습니다…'; say('손 인식 준비 중')
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') { void fallback('Worker canvas unavailable'); return }
  try {
    const instance = new Worker(new URL('./mamma-tracking.worker.ts', import.meta.url), { type: 'module' }); worker = instance
    timeout = setTimeout(() => { if (current()) void fallback?.('Worker initialization timed out') }, 45000)
    instance.onmessage = ({ data }) => {
      if (!current() || worker !== instance) return
      if (data.type === 'ready') trackingReady()
      else if (data.type === 'hands') { busy = false; if (!document.hidden) receive(data) }
      else void fallback?.(data.message)
    }
    instance.onerror = event => { event.preventDefault(); if (current()) void fallback?.(event.message) }
    instance.onmessageerror = () => { if (current()) void fallback?.('Bitmap transfer unavailable') }
    instance.postMessage({ type: 'init', base })
  } catch (error) { void fallback(error) }
}
retry.onclick = prepare
button.onclick = async () => {
  if (active) { stop(); guide.textContent = '양손을 펼쳐 늘리기 · 엄지와 검지로 흔들어 회전 · OK 사인이면 피자 완성'; return }
  if (starting) return
  starting = true; button.disabled = true; const token = ++generation
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('카메라는 HTTPS 또는 localhost에서 사용할 수 있습니다.')
    say('카메라 준비 중')
    const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
    if (token !== generation) { acquired.getTracks().forEach(track => track.stop()); return }
    stream = acquired; video.srcObject = stream; await video.play()
    if (token !== generation) return
    active = true; host.classList.add('live'); button.textContent = '카메라 끄기'; resize(); lastVideoTime = -1; prepare()
    for (const track of stream.getVideoTracks()) track.onended = () => { if (token === generation) { stop(); guide.textContent = '카메라 연결이 끊겼습니다. 연결을 확인하고 다시 시작해 주세요.' } }
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    stop(); say('카메라 연결 확인')
    guide.textContent = name === 'NotAllowedError' ? '카메라 권한을 허용한 뒤 다시 시작해 주세요. 인앱에서 권한을 허용할 수 없으면 Safari 또는 Chrome에서 열어 주세요.'
      : name === 'NotFoundError' ? '연결된 카메라가 없습니다. 카메라를 연결한 뒤 다시 시작해 주세요.' : '카메라를 켤 수 없습니다. HTTPS 또는 localhost에서 카메라 연결을 확인해 주세요.'
  } finally { starting = false; button.disabled = false }
}
async function capture(time: number) {
  const token = generation, run = attempt
  busy = true; lastCapture = time; lastVideoTime = video.currentTime
  let bitmap: ImageBitmap | undefined
  try {
    if (mainTracker || canvasCapture) {
      const h = Math.max(1, Math.round(640 * video.videoHeight / video.videoWidth))
      if (captureCanvas.width !== 640 || captureCanvas.height !== h) { captureCanvas.width = 640; captureCanvas.height = h }
      captureContext.drawImage(video, 0, 0, 640, h)
    }
    if (mainTracker) {
      const result = mainTracker.detect(captureCanvas, time, needsFace())
      if (token === generation && run === attempt) { busy = false; if (!document.hidden) receive(result) }
      return
    }
    if (canvasCapture) bitmap = await createImageBitmap(captureCanvas)
    else try { bitmap = await createImageBitmap(video, { resizeWidth: 640, resizeHeight: Math.max(1, Math.round(640 * video.videoHeight / video.videoWidth)) }) }
    catch { if (token === generation && run === attempt) { canvasCapture = true; busy = false }; return }
    if (token !== generation || run !== attempt || !worker || document.hidden) { bitmap.close(); if (token === generation && run === attempt) busy = false; return }
    worker.postMessage({ type: 'frame', frame: bitmap, time, withFace: needsFace() }, [bitmap]); bitmap = undefined
  } catch (error) {
    bitmap?.close()
    if (token === generation && run === attempt) {
      if (worker && fallback) void fallback(error)
      else trackingError(error)
    }
  }
}
function animate(time: number) {
  frameId = 0
  if (disposed || document.hidden) return
  const dt = Math.min(.05, Math.max(0, (time - lastTime) / 1000)); lastTime = time
  if (active && ready && busy && time - lastCapture > 8000) {
    if (worker && fallback) void fallback('Inference timed out'); else trackingError('Inference timed out')
  }
  if (active && ready && !busy && video.readyState >= 2 && time - lastCapture > 42 && video.currentTime !== lastVideoTime) void capture(time)
  const current = hands.sample(time / 1000)
  completion.step(dt, active && ready ? current : [], time / 1000)
  if (completion.phase === 'raw') simulation.step(dt, current, time / 1000, aspect)
  const pose = simulation
  if (completion.phase !== 'raw') {
    pose.mode = 'idle'
    const blend = 1 - Math.exp(-dt * 8)
    pose.stretch += (1 - pose.stretch) * blend
    pose.stretchVelocity *= Math.exp(-dt * 12)
    pose.angularSpeed *= Math.exp(-dt * 12)
    pose.phase *= Math.exp(-dt * 12)
    const reveal = THREE.MathUtils.smoothstep(completion.elapsed, 2.35, 3.1)
    pose.tiltX += ((-1.18 + reveal * .86) - pose.tiltX) * blend
    pose.tiltY *= 1 - blend; pose.gripAngle *= 1 - blend
    pose.center.x += (.5 - pose.center.x) * blend
    pose.center.y += (.54 - pose.center.y) * blend
  }
  const spinning = active && ready && completion.phase === 'raw' && (pose.mode === 'spin' || Math.abs(pose.angularSpeed) > .7)
  toss.step(dt, spinning, time - mouthSeen < 250 ? mouth : undefined)
  host.dataset.airborne = String(toss.height > .001)
  dough.mesh.position.set((pose.center.x - .5) * 7 * aspect, (.5 - pose.center.y) * 7 + toss.height, 0)
  dough.mesh.rotation.set(pose.tiltX, pose.tiltY, pose.gripAngle)
  dough.mesh.scale.setScalar(modelScale)
  dough.uniforms.doughStretch.value = pose.stretch
  dough.uniforms.doughSpin.value = pose.angularSpeed
  dough.uniforms.doughPhase.value = pose.phase
  dough.uniforms.doughTime.value = time / 1000
  dough.uniforms.doughGrip.value = pose.mode === 'stretch' ? 1 : 0
  dough.uniforms.doughElastic.value = pose.stretchVelocity
  host.dataset.mode = pose.mode
  host.dataset.pizza = completion.phase
  const baked = completion.phase === 'raw' ? 0 : THREE.MathUtils.smoothstep(completion.elapsed, .25, 1.6)
  dough.mesh.material.color.copy(rawColor).lerp(bakedColor, baked)
  dough.mesh.material.roughness = .94 - baked * .14
  toppings.update(completion.elapsed, completion.phase !== 'raw')
  if (active && completion.phase === 'finished' && faceTarget && time - faceSeen < 450) {
    if (!facePose) facePose = { ...faceTarget }
    const alpha = 1 - Math.exp(-dt * 15)
    facePose.x += (faceTarget.x - facePose.x) * alpha; facePose.y += (faceTarget.y - facePose.y) * alpha
    facePose.width += (faceTarget.width - facePose.width) * alpha
    facePose.angle += Math.atan2(Math.sin(faceTarget.angle - facePose.angle), Math.cos(faceTarget.angle - facePose.angle)) * alpha
    moustache.style.left = `${facePose.x}px`; moustache.style.top = `${facePose.y}px`; moustache.style.width = `${facePose.width}px`
    moustache.style.transform = `translate(-50%, -50%) rotate(${facePose.angle}rad)`
    moustache.classList.add('seen')
  } else { moustache.classList.remove('seen'); facePose = undefined }
  markers.forEach((marker, i) => {
    const hand = current[i]
    marker.classList.toggle('seen', !!hand && ready)
    if (hand) { marker.style.left = `${hand.palm.x * width}px`; marker.style.top = `${hand.palm.y * height}px` }
  })
  if (ready) say(completion.phase === 'topping' ? '토핑이 내려와요!' : completion.phase === 'finished' ? (faceFailed ? '피자 완성! · 수염 인식 다시 준비 필요' : 'Buon appetito!') : current.some(hand => hand.gesture === 'ok') ? 'OK! 잠시 유지해 주세요' : pose.mode === 'stretch' ? '도우 늘리기' : pose.mode === 'spin' ? '공중 회전 · 사이드뷰' : Math.abs(pose.angularSpeed) > .7 ? '관성으로 회전 중' : current.length ? `손 ${current.length} / 2 · OK 사인이면 피자 완성` : '양손을 비춰 주세요')
  renderer.render(scene, camera)
  frameId = requestAnimationFrame(animate)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; if (active) { video.pause(); stream?.getVideoTracks().forEach(track => { track.enabled = false }) } }
  else {
    lastTime = performance.now(); hands.clear()
    if (active) { stream?.getVideoTracks().forEach(track => { track.enabled = true }); void video.play().catch(() => { stop(); guide.textContent = '카메라를 다시 시작해 주세요.' }) }
    if (!frameId && !disposed) frameId = requestAnimationFrame(animate)
  }
})
frameId = requestAnimationFrame(animate)
window.addEventListener('pagehide', event => {
  disposed = true; stop(); cancelAnimationFrame(frameId)
  if (!event.persisted) { toppings.dispose(); dough.dispose(); environment.dispose(); renderer.dispose(); window.removeEventListener('resize', resize) }
})
window.addEventListener('pageshow', event => { if (event.persisted) { disposed = false; lastTime = performance.now(); frameId = requestAnimationFrame(animate) } })
}
mountMamma()
