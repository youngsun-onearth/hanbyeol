import './watertouch.css'
import * as THREE from 'three'

document.title = 'WaterTouch'
document.body.className = 'water-body'
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="water-page" aria-label="손끝으로 만드는 물결">
  <header class="water-heading"><small>INTERACTIVE WATER / 08</small><h1>WaterTouch</h1><p>손끝이 닿는 곳마다, 물결이 시작됩니다.</p></header>
  <output class="water-status" aria-live="polite">카메라 꺼짐</output>
  <section class="water-controls"><p id="water-message">양손을 펼쳐 카메라에 비춰 보세요.<br>열 손가락을 따라 물결이 번지고, 움직임을 따라 물살이 갈라집니다.</p><button id="water-start">카메라 시작</button></section>
</main>`
const host = document.querySelector<HTMLElement>('.water-page')!
const button = document.querySelector<HTMLButtonElement>('#water-start')!
const message = document.querySelector<HTMLElement>('#water-message')!
const status = document.querySelector<HTMLOutputElement>('.water-status')!
const video = document.createElement('video')
video.muted = true
video.playsInline = true
let stream: MediaStream | undefined
let worker: Worker | undefined
let active = false
let starting = false
let ready = false
let busy = false
let generation = 0
let lastFrame = -1
let lastDetection = 0
let lastHands = 0
type Tip = { x: number; y: number; fresh: boolean }
const tips = new Map<string, Tip>()
const width = 256
const height = 192
let current = new Float32Array(width * height)
let previous = new Float32Array(width * height)
let next = new Float32Array(width * height)
const pixels = new Uint8Array(width * height * 4)
const field = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat)
field.magFilter = THREE.LinearFilter
field.minFilter = THREE.LinearFilter
field.needsUpdate = true
const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
host.prepend(renderer.domElement)
const cameraTexture = new THREE.VideoTexture(video)
const uniforms = {
  cameraImage: { value: cameraTexture }, water: { value: field },
  texel: { value: new THREE.Vector2(1 / width, 1 / height) },
  crop: { value: new THREE.Vector2(1, 1) }, live: { value: 0 },
}
const material = new THREE.ShaderMaterial({ uniforms,
  vertexShader: `varying vec2 uvWater; void main(){uvWater=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: `
    varying vec2 uvWater;
    uniform sampler2D cameraImage, water;
    uniform vec2 texel, crop;
    uniform float live;
    void main(){
      vec2 uv=uvWater;
      float l=texture2D(water,uv-vec2(texel.x,0.)).r;
      float r=texture2D(water,uv+vec2(texel.x,0.)).r;
      float b=texture2D(water,uv-vec2(0.,texel.y)).r;
      float t=texture2D(water,uv+vec2(0.,texel.y)).r;
      vec2 normal=vec2(r-l,t-b);
      vec2 bent=clamp(uv+normal*.17,0.001,.999);
      vec2 source=(bent-.5)*crop+.5;
      source.x=1.-source.x;
      vec3 image=texture2D(cameraImage,source).rgb;
      vec3 idle=mix(vec3(.025,.07,.085),vec3(.08,.24,.26),max(0.,1.-length((uv-.5)*1.5)));
      vec3 color=mix(idle,image,live);
      float light=dot(normal,vec2(-.65,.75));
      color+=light*.65+pow(max(0.,light),2.)*1.4;
      gl_FragColor=vec4(color,1.);
    }`,
})
const scene = new THREE.Scene()
const geometry = new THREE.PlaneGeometry(2, 2)
scene.add(new THREE.Mesh(geometry, material))
const camera = new THREE.Camera()
function resize() {
  renderer.setSize(host.clientWidth, host.clientHeight)
  const screenAspect = host.clientWidth / host.clientHeight
  const videoAspect = (video.videoWidth || 1280) / (video.videoHeight || 720)
  uniforms.crop.value.set(Math.min(1, screenAspect / videoAspect), Math.min(1, videoAspect / screenAspect))
  tips.clear()
}
window.addEventListener('resize', resize)
resize()

function disturb(x: number, y: number, amount: number) {
  const cx = x * (width - 1), cy = y * (height - 1)
  const rx = 3.4, ry = rx * host.clientWidth / host.clientHeight * height / width
  for (let j = Math.max(1, Math.floor(cy - ry)); j <= Math.min(height - 2, cy + ry); j++) {
    for (let i = Math.max(1, Math.floor(cx - rx)); i <= Math.min(width - 2, cx + rx); i++) {
      const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2
      if (d < 1) current[j * width + i] += (1 - d) ** 2 * amount
    }
  }
}
function receiveHands(data: { hands: { x: number; y: number }[][]; labels: string[] }) {
  const seen = new Set<string>()
  data.hands.forEach((hand, h) => {
    for (const index of [4, 8, 12, 16, 20]) {
      const point = hand[index]
      const x = (1 - point.x - .5) / uniforms.crop.value.x + .5
      const y = (.5 - point.y) / uniforms.crop.value.y + .5
      if (x < 0 || x > 1 || y < 0 || y > 1) continue
      const key = `${data.labels[h] || h}-${index}`
      seen.add(key)
      const old = tips.get(key)
      // Smooth detection jitter without delaying fast movements.
      tips.set(key, { x: old ? old.x * .25 + x * .75 : x, y: old ? old.y * .25 + y * .75 : y, fresh: !old })
    }
  })
  for (const key of tips.keys()) if (!seen.has(key)) tips.delete(key)
  status.textContent = `${data.hands.length} / 2 손 · ${seen.size} / 10 손끝`
  lastHands = performance.now()
}
const positions = new Map<string, { x: number; y: number }>()
function step() {
  for (const [key, tip] of tips) {
    const old = positions.get(key)
    const distance = old && !tip.fresh ? Math.hypot((tip.x - old.x) * width, (tip.y - old.y) * height) : 0
    const count = Math.min(40, Math.max(1, Math.ceil(distance)))
    for (let k = 1; k <= count; k++) {
      const fraction = k / count
      disturb(old && !tip.fresh ? old.x + (tip.x - old.x) * fraction : tip.x,
        old && !tip.fresh ? old.y + (tip.y - old.y) * fraction : tip.y,
        tip.fresh ? .32 : Math.min(.16, .009 + distance * .013) / Math.sqrt(count))
    }
    positions.set(key, { x: tip.x, y: tip.y })
    tip.fresh = false
  }
  for (const key of positions.keys()) if (!tips.has(key)) positions.delete(key)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      next[i] = (2 * current[i] - previous[i] + .44 * (current[i - 1] + current[i + 1] + current[i - width] + current[i + width] - 4 * current[i])) * .987
    }
  }
  const swap = previous; previous = current; current = next; next = swap
}
function stop() {
  generation++
  active = false; ready = false; busy = false
  worker?.terminate(); worker = undefined
  stream?.getTracks().forEach(track => track.stop()); stream = undefined
  video.srcObject = null
  tips.clear(); positions.clear()
  uniforms.live.value = 0
  button.textContent = '카메라 시작'
  status.textContent = '카메라 꺼짐'
}
button.onclick = async () => {
  if (active) { stop(); message.textContent = '카메라가 꺼졌습니다. 다시 시작해 물결을 만들어 보세요.'; return }
  if (starting) return
  starting = true; button.disabled = true
  const token = ++generation
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('secure-context')
    message.textContent = '카메라와 손 추적을 준비하고 있습니다…'
    const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
    if (token !== generation) { acquired.getTracks().forEach(t => t.stop()); return }
    stream = acquired; video.srcObject = stream
    await video.play()
    if (token !== generation) return
    active = true; uniforms.live.value = 1; lastFrame = -1
    resize()
    worker = new Worker(new URL('./water-tracking.worker.ts', import.meta.url), { type: 'module' })
    const timeout = window.setTimeout(() => { if (!ready && active) fail('손 추적 준비 시간이 초과되었습니다. 다시 시작해 주세요.') }, 45000)
    worker.onmessage = ({ data }) => {
      if (token !== generation) return
      if (data.type === 'ready') {
        clearTimeout(timeout); ready = true
        message.textContent = '양손을 펼치고 천천히 움직여 보세요. 손끝을 따라 물살이 흐릅니다.'
      } else if (data.type === 'hands') { busy = false; receiveHands(data) }
      else { clearTimeout(timeout); fail('손 추적을 불러오지 못했습니다. 다시 시작해 주세요.') }
    }
    worker.onerror = () => { clearTimeout(timeout); fail('손 추적을 실행하지 못했습니다. 최신 브라우저에서 다시 시도해 주세요.') }
    worker.postMessage({ type: 'init', base: new URL(import.meta.env.BASE_URL, location.href).href })
    button.textContent = '카메라 끄기'; status.textContent = '손 추적 준비 중'
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    fail(name === 'NotAllowedError' ? '카메라 권한이 필요합니다. 브라우저에서 카메라를 허용한 뒤 다시 시작해 주세요.' : name === 'NotFoundError' ? '연결된 카메라가 없습니다. 카메라를 연결한 뒤 다시 시작해 주세요.' : '카메라를 시작하지 못했습니다. HTTPS 또는 localhost에서 카메라 연결을 확인해 주세요.')
  } finally { starting = false; button.disabled = false }
}
function fail(text: string) { stop(); message.textContent = text; status.textContent = '다시 시도 필요' }
let lastTime = performance.now(), accumulator = 0
async function capture(time: number) {
  busy = true; lastDetection = time; lastFrame = video.currentTime
  const token = generation
  try {
    const frame = await createImageBitmap(video)
    if (token !== generation || !worker) { frame.close(); return }
    worker.postMessage({ type: 'frame', frame, time }, [frame])
  } catch { if (token === generation) fail('카메라 영상을 읽지 못했습니다. 다시 시작해 주세요.') }
}
renderer.setAnimationLoop((time: number) => {
  accumulator += Math.min((time - lastTime) / 1000, .05); lastTime = time
  if (active && ready && !busy && !document.hidden && time - lastDetection > 40 && video.readyState >= 2 && video.currentTime !== lastFrame) void capture(time)
  if (time - lastHands > 600) tips.clear()
  while (accumulator >= 1 / 60) { step(); accumulator -= 1 / 60 }
  for (let i = 0; i < current.length; i++) {
    const value = Math.round(THREE.MathUtils.clamp(.5 + current[i] * .35, 0, 1) * 255)
    pixels[i * 4] = value; pixels[i * 4 + 3] = 255
  }
  field.needsUpdate = true
  renderer.render(scene, camera)
})
window.addEventListener('pagehide', () => {
  stop(); renderer.setAnimationLoop(null)
  geometry.dispose(); material.dispose(); field.dispose(); cameraTexture.dispose(); renderer.dispose()
})
