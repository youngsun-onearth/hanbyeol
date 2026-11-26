import './garden.css'

document.title = '꽃밭 · 돼지의 작은 정원'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#769541')
document.querySelector('meta[name="description"]')?.setAttribute('content', '픽셀 잔디밭의 작은 돼지가 당신을 바라봐요. 클릭하거나 터치한 곳에 분홍색 꽃을 피워보세요.')
const cube = (className: string, content = '') => `<span class="voxel ${className}"><span class="voxel-face front">${content}</span><span class="voxel-face back"></span><span class="voxel-face left"></span><span class="voxel-face right"></span><span class="voxel-face top"></span><span class="voxel-face bottom"></span></span>`
const blade = Array.from({ length: 8 }, (_, i) => {
  const y = 22 + i * 19
  return `<path d="M80 ${y - 20} L108 ${y + 8} 80 ${y + 36} 52 ${y + 8}Z" fill="#083d33"/><path d="M80 ${y} L99 ${y + 19} 80 ${y + 38} 61 ${y + 19}Z" fill="${i % 2 ? '#1dbdaa' : '#27dcca'}"/><path d="M80 ${y} L99 ${y + 19} 80 ${y + 19} 61 ${y + 19}Z" fill="#43e7d0" opacity=".7"/>`
}).join('')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="garden-page" aria-label="픽셀 꽃밭">
  <canvas id="meadow" aria-hidden="true"></canvas>
  <canvas id="blossoms" aria-hidden="true"></canvas>
  <div class="pig-stage"><div class="pig-shadow"></div>
    <button class="pig" type="button" aria-label="돼지 앞에 꽃 피우기">
      ${cube('pig-body')}
      ${cube('leg leg-back-left')}${cube('leg leg-back-right')}${cube('leg leg-front-left')}${cube('leg leg-front-right')}
      ${cube('pig-head', '<span class="pixel-eye eye-left"><span class="pixel-pupil"></span></span><span class="pixel-eye eye-right"><span class="pixel-pupil"></span></span><span class="snout"><i></i><i></i></span>')}
    </button>
  </div>
  <div class="garden-sword" aria-hidden="true"><svg viewBox="0 0 160 326" shape-rendering="crispEdges">${blade}<path d="M22 172 L42 192 61 172 80 191 99 172 118 192 138 172 158 192 119 231 99 211 80 230 61 211 41 231 2 192Z" fill="#072e29"/><path d="M22 187 L42 207 61 188 80 207 99 188 119 207 138 187 149 198 119 221 99 202 80 220 61 202 41 221 11 198Z" fill="#147e6e"/><path d="M80 211 L99 230 80 249 61 230Z M80 249 L99 268 80 287 61 268Z" fill="#624917"/><path d="M80 230 L99 249 80 268 61 249Z" fill="#9b7325"/><path d="M80 270 L108 298 80 326 52 298Z" fill="#073e35"/><path d="M80 286 L92 298 80 310 68 298Z" fill="#1c9886"/></svg></div>
</main>`

const backdrop = document.querySelector<HTMLCanvasElement>('#meadow')!
const backdropCtx = backdrop.getContext('2d')!
const canvas = document.querySelector<HTMLCanvasElement>('#blossoms')!
const ctx = canvas.getContext('2d')!
const terrain = document.createElement('canvas'), ground = terrain.getContext('2d')!
const page = document.querySelector<HTMLElement>('.garden-page')!
const pig = document.querySelector<HTMLButtonElement>('.pig')!
const head = document.querySelector<HTMLElement>('.pig-head')!
const pupils = document.querySelectorAll<HTMLElement>('.pixel-pupil')
const sword = document.querySelector<HTMLDivElement>('.garden-sword')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let width = innerWidth, height = innerHeight, factor = 3
let targetX = 0, targetY = 0, gazeX = 0, gazeY = 0
let bounds = pig.getBoundingClientRect()
type Flower = { x: number; y: number; size: number; born: number; variant: number }
const flowers: Flower[] = []
const cutBackground = new Set<string>()
const flowerKey = (flower: { x: number; y: number }) => `${flower.x}:${flower.y}`
let planted: Flower[] = []
let seed = 317
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const pattern = ['00111100', '00122100', '11233211', '12344321', '12344321', '11233211', '00122100', '00111100']
const flowerPalettes = [['', '#f6b9df', '#efa0d2', '#e97ec2', '#d65da6'], ['', '#f6b7e3', '#dea8e3', '#cd9dda', '#b86ebe'], ['', '#ffc7e5', '#f5a4d4', '#ed82bf', '#e565ac']]
function drawFlowerShadow(x: number, y: number, size: number, progress = 1) {
  const s = size * progress
  backdropCtx.fillStyle = '#3e68295c'
  backdropCtx.fillRect(Math.round(x - s * .7), Math.round(y + s * .4), s * 2.3, Math.max(1, s * .45))
}
function drawFlower(g: CanvasRenderingContext2D, x: number, y: number, size: number, variant: number, progress = 1) {
  const s = size * progress
  g.save(); g.translate(Math.round(x), Math.round(y))
  g.fillStyle = '#4f792c'; g.fillRect(-s * .08, -s * .3, Math.max(1, s * .12), s * .8)
  g.fillStyle = '#61933b'; g.fillRect(-s * .38, s * .1, s * .32, s * .15)
  const colors = flowerPalettes[variant % flowerPalettes.length]!, pixel = s / 8
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const value = Number(pattern[row]![col]); if (!value) continue
    g.fillStyle = colors[value]!
    g.fillRect(Math.round((col - 4) * pixel), Math.round((row - 4) * pixel * .6 - s * .3), Math.ceil(pixel), Math.ceil(pixel * .6))
  }
  g.restore()
}
function makeTerrain() {
  seed = 317
  const w = terrain.width, h = terrain.height
  ground.fillStyle = '#85a54a'; ground.fillRect(0, 0, w, h)
  const grassColors = ['#91ad50', '#a0b95a', '#8ba74d', '#7e9b40', '#77933c', '#aec66a', '#93ad53']
  for (let y = 0; y < h; y += 5) for (let x = 0; x < w; x += 5) {
    ground.fillStyle = grassColors[Math.floor(random() * grassColors.length)]!
    ground.fillRect(x, y, 5, 5)
    if (random() < .25) { ground.fillStyle = '#c2d27635'; ground.fillRect(x, y, 2, 2) }
  }
  // A low, block-built dirt bank gives the meadow the reference's voxel depth.
  const ridge = h * .23
  for (let x = 0; x < w; x += 8) {
    const top = Math.floor(h * .07 + Math.sin(x / w * 5) * h * .025)
    const bottom = Math.floor(ridge + Math.sin(x / w * 5 + 1) * h * .04)
    for (let y = top; y < bottom; y += 7) {
      ground.fillStyle = ['#66503c', '#755b42', '#544b38', '#80664d', '#584b3d', '#697054'][Math.floor(random() * 6)]!
      ground.fillRect(x, y, 8, 7)
      if (random() < .2) { ground.fillStyle = '#65646a'; ground.fillRect(x + 2, y + 1, 2, 3) }
    }
    ground.fillStyle = ['#6d8a34', '#799c3d', '#92ad4f'][Math.floor(random() * 3)]!
    ground.fillRect(x, top, 8, 8 + Math.floor(random() * 8))
    ground.fillStyle = '#b3c66a'; ground.fillRect(x, top - 3, 8, 3)
  }
  // Distant grasses and foreground tufts use hard pixel edges, never a photo texture.
  for (let i = 0; i < 65; i++) {
    const x = random() * w, y = h * .28 + random() * h * .7
    if (Math.abs(x / w - .5) < .17 && Math.abs(y / h - .57) < .2) continue
    const scale = .5 + y / h
    for (let j = 0; j < 4; j++) {
      const length = (4 + random() * 11) * scale
      ground.fillStyle = j % 2 ? '#83a942' : '#6d9338'
      ground.fillRect(Math.floor(x + j * 3 * scale), Math.floor(y - length), Math.ceil(2 * scale), Math.ceil(length))
      ground.fillRect(Math.floor(x + j * 3 * scale - 2), Math.floor(y - length * .7), 3, 2)
    }
  }
  flowers.length = 0
  seed = 2048
  for (let i = 0; i < 65; i++) {
    const x = random(), y = .29 + random() * .69
    if (Math.abs(x - .5) < .17 && y > .4 && y < .77) continue
    const flower = { x, y, size: 16 + y * 42, born: 0, variant: Math.floor(random() * 3) }
    if (!cutBackground.has(flowerKey(flower))) flowers.push(flower)
  }
}
function resize() {
  width = innerWidth; height = innerHeight; factor = width < 600 ? 2 : 3
  canvas.width = backdrop.width = terrain.width = Math.ceil(width / factor)
  canvas.height = backdrop.height = terrain.height = Math.ceil(height / factor)
  ctx.imageSmoothingEnabled = false
  backdropCtx.imageSmoothingEnabled = false
  makeTerrain(); backdropCtx.drawImage(terrain, 0, 0); bounds = pig.getBoundingClientRect()
}
addEventListener('resize', resize); resize()
const clamp = (v: number) => Math.max(-1, Math.min(1, v))
function look(x: number, y: number) {
  targetX = clamp((x - bounds.left - bounds.width / 2) / Math.max(140, width * .4))
  targetY = clamp((y - bounds.top - bounds.height * .38) / Math.max(140, height * .4))
}
const flowerSizeFor = (heldMs: number) => 42 + Math.min(Math.max(0, heldMs) / 2500, 1) * 138
function plant(x: number, y: number, heldMs = 0) {
  look(x, y)
  planted.push({ x: x / width, y: y / height, size: flowerSizeFor(heldMs), born: performance.now(), variant: Math.floor(Math.random() * 3) })
}
addEventListener('pointermove', e => look(e.clientX, e.clientY), { passive: true })
type Point = { x: number; y: number }
let gesture: { id: number; start: Point; previous: Point; dragging: boolean; startedAt: number } | undefined
function distanceToSegment(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, squared = dx * dx + dy * dy
  const t = squared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / squared))
  return Math.hypot(point.x - a.x - dx * t, point.y - a.y - dy * t)
}
function cutFlowers(a: Point, b: Point) {
  const hit = (flower: Flower) => distanceToSegment({ x: flower.x * width, y: flower.y * height - flower.size * .3 }, a, b) <= 17 + flower.size * .4
  for (let i = flowers.length - 1; i >= 0; i--) {
    if (hit(flowers[i]!)) { cutBackground.add(flowerKey(flowers[i]!)); flowers.splice(i, 1) }
  }
  planted = planted.filter(flower => !hit(flower))
}
function moveSword(point: Point, previous: Point) {
  sword.style.left = `${point.x}px`; sword.style.top = `${point.y}px`
  const tilt = Math.max(-28, Math.min(28, (point.x - previous.x) * .7))
  sword.style.setProperty('--sword-tilt', `${25 + tilt}deg`)
}
function endDrag() { gesture = undefined; page.classList.remove('cutting') }
page.addEventListener('pointerdown', e => {
  if (e.button !== 0 || gesture) return
  e.preventDefault(); page.setPointerCapture(e.pointerId)
  const point = { x: e.clientX, y: e.clientY }
  gesture = { id: e.pointerId, start: point, previous: point, dragging: false, startedAt: performance.now() }
  look(point.x, point.y)
})
page.addEventListener('pointermove', e => {
  if (!gesture || gesture.id !== e.pointerId) return
  const point = { x: e.clientX, y: e.clientY }
  if (!gesture.dragging && Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) >= 8) {
    gesture.dragging = true; page.classList.add('cutting')
  }
  if (gesture.dragging) { moveSword(point, gesture.previous); cutFlowers(gesture.previous, point) }
  gesture.previous = point
})
page.addEventListener('pointerup', e => {
  if (!gesture || gesture.id !== e.pointerId) return
  const point = { x: e.clientX, y: e.clientY }
  if (gesture.dragging) cutFlowers(gesture.previous, point)
  else plant(point.x, point.y, performance.now() - gesture.startedAt)
  endDrag()
})
for (const name of ['pointercancel', 'lostpointercapture']) page.addEventListener(name, e => { if ((e as PointerEvent).pointerId === gesture?.id) endDrag() })
pig.addEventListener('click', e => { if (e.detail === 0) plant(width / 2, height * .78) })
addEventListener('blur', () => { targetX = 0; targetY = 0; endDrag() })
document.addEventListener('pointerleave', () => { targetX = 0; targetY = 0 })
let previous = performance.now()
function frame(now: number) {
  const dt = Math.min(.1, (now - previous) / 1000); previous = now
  const ease = reduced ? 1 : 1 - Math.exp(-dt * 9)
  gazeX += (targetX - gazeX) * ease; gazeY += (targetY - gazeY) * ease
  head.style.transform = `rotateX(${-9 - gazeY * 14}deg) rotateY(${gazeX * 29}deg)`
  pupils.forEach(pupil => pupil.style.transform = `translate(${gazeX * 15}%, ${gazeY * 9}%)`)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  // Ground shadows stay behind the pig; petals retain their foreground layer.
  backdropCtx.drawImage(terrain, 0, 0)
  for (const flower of [...flowers, ...planted].sort((a, b) => a.y - b.y)) {
    const t = flower.born === 0 || reduced ? 1 : Math.min(1, (now - flower.born) / 600)
    const progress = 1 - (1 - t) ** 3
    drawFlowerShadow(flower.x * canvas.width, flower.y * canvas.height, flower.size / factor, progress)
    drawFlower(ctx, flower.x * canvas.width, flower.y * canvas.height, flower.size / factor, flower.variant, progress)
  }
  if (gesture && !gesture.dragging && now - gesture.startedAt > 180) {
    backdropCtx.globalAlpha = .45
    drawFlowerShadow(gesture.previous.x / factor, gesture.previous.y / factor, flowerSizeFor(now - gesture.startedAt) / factor)
    backdropCtx.globalAlpha = 1
    ctx.globalAlpha = .45
    drawFlower(ctx, gesture.previous.x / factor, gesture.previous.y / factor, flowerSizeFor(now - gesture.startedAt) / factor, 0)
  }
  ctx.globalAlpha = 1
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

