import './fire.css'

document.title = '할 수 있다!!! · 응원의 불씨'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#e8e0cc')
document.querySelector('meta[name="description"]')?.setAttribute('content', '종이 위에 클릭하고, 꾹 누르고, 드래그하며 응원의 불씨를 피워보세요.')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="fire-page">
<div class="paper-grain" aria-hidden="true"></div>
<header><span>✳ &nbsp; A LITTLE SPARK</span><small>FOR YOUR NEXT CHALLENGE</small></header>
<section class="message"><p>마음속의 불씨를, 더 뜨겁게.</p><h1 data-text="할 수 있다!!!">할 수 있다!!!</h1><div>너의 모든 도전을 응원해.</div></section>
<canvas id="fire" aria-hidden="true"></canvas>
<div id="surface" tabindex="0" role="button" aria-label="클릭 또는 터치로 불을 피우세요. 길게 누르면 커지고 드래그 후 놓으면 경로를 따라 불이 붙습니다. Enter 또는 스페이스로도 불을 피울 수 있습니다."></div>
<footer><span>✧ &nbsp; 톡, 불씨 피우기</span><span>◉ &nbsp; 꾹 눌러 더 크게</span><span>〰 &nbsp; 드래그로 불길 잇기</span><p>작은 불씨 하나가, 커다란 용기가 되기를.</p></footer>
</main>`
const canvas = document.querySelector<HTMLCanvasElement>('#fire')!
const ctx = canvas.getContext('2d')!
const mask = document.createElement('canvas'), maskCtx = mask.getContext('2d')!
const surface = document.querySelector<HTMLDivElement>('#surface')!
const heading = document.querySelector<HTMLHeadingElement>('h1')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const fade = (life: number, duration = .9) => { const t = Math.max(0, Math.min(1, life / duration)); return t * t * (3 - 2 * t) }
type Point = { x: number; y: number }
type Gesture = { start: number; points: Point[]; current: Point }
type Burn = Point & { radius: number; life: number; age: number; stretch: number; seed: number; outline: Point[] }
type Source = Point & { power: number; life: number; carry: number; shape: number }
type Particle = Point & { vx: number; vy: number; life: number; total: number; sourceLife: number; size: number; smoke: boolean; seed: number }
let width = innerWidth, height = innerHeight, title = heading.getBoundingClientRect()
let burns: Burn[] = [], sources: Source[] = [], particles: Particle[] = []
let queue: (Point & { power: number; at: number })[] = []
const gestures = new Map<number, Gesture>()
function resize() {
  width = innerWidth; height = innerHeight
  const dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  mask.width = width; mask.height = height; title = heading.getBoundingClientRect()
}
addEventListener('resize', resize); resize(); void document.fonts.ready.then(resize)
function makeSprite(smoke: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!, gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  if (smoke) { gradient.addColorStop(0, '#30272140'); gradient.addColorStop(.5, '#3e342e20'); gradient.addColorStop(1, '#3e342e00') }
  else { gradient.addColorStop(0, '#fff4b5'); gradient.addColorStop(.2, '#ffc453'); gradient.addColorStop(.45, '#ff7514d9'); gradient.addColorStop(1, '#e64e0000') }
  g.fillStyle = gradient; g.fillRect(0, 0, 64, 64); return c
}
const flameSprite = makeSprite(false), smokeSprite = makeSprite(true)
function ignite(x: number, y: number, power: number) {
  const seed = rand(0, 100)
  burns.push({ x, y, radius: 18 + power * 20, life: 2, age: 0, stretch: rand(.65, 1.2), seed,
    outline: Array.from({ length: 90 }, (_, i) => {
      const a = i / 90 * Math.PI * 2
      const r = 1 + .18 * Math.sin(a * 3 + seed) + .1 * Math.sin(a * 7 + seed * 2) + .045 * Math.sin(a * 19 + seed) + rand(-.055, .055) + (i % 13 === Math.floor(seed) % 13 ? -.13 : 0)
      return { x: Math.cos(a) * r, y: Math.sin(a) * r }
    }) })
  sources.push({ x, y, power, life: 2, carry: 0, shape: Math.floor(rand(0, 4)) })
  burns = burns.slice(-180); sources = sources.slice(-90)
}
function emit(source: Source, smoke = false) {
  const life = Math.max(.001, Math.min(source.life, smoke ? rand(1.5, 2.8) : rand(.35, .85)))
  const spread = source.power * (source.shape === 1 ? 19 : source.shape === 2 ? 5 : 12)
  particles.push({ x: source.x + rand(-spread, spread), y: source.y + rand(-4, 4) * source.power,
    vx: rand(-14, 14) * source.power, vy: -rand(smoke ? 24 : 48, smoke ? 48 : 115) * source.power * (source.shape === 2 ? 1.3 : 1),
    life, total: life, sourceLife: source.life, size: rand(smoke ? 13 : 8, smoke ? 25 : 19) * source.power, smoke, seed: rand(0, 7) })
}
function tongue(x: number, y: number, size: number, now: number, seed: number) {
  const t = (reduced ? 0 : now * .0025) + seed, sway = Math.sin(t * 1.7) * size * .28, height = size * (1.8 + .45 * Math.sin(t * 2.3))
  ctx.save(); ctx.translate(x, y)
  for (let layer = 0; layer < 3; layer++) {
    const h = height * (1 - layer * .23), w = size * (.32 - layer * .065)
    const g = ctx.createLinearGradient(0, 4, 0, -h)
    g.addColorStop(0, layer === 2 ? '#fff2a1' : '#ffbf4cd9'); g.addColorStop(.35, layer === 2 ? '#ffd56fcc' : '#ff8614cc'); g.addColorStop(.8, '#db4a0073'); g.addColorStop(1, '#a62c0000')
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w, 0)
    ctx.bezierCurveTo(-w * 2, -h * .35, sway - w, -h * .48, sway, -h)
    ctx.bezierCurveTo(sway + w * .8, -h * .6, w * 1.8, -h * .36, w, 0)
    ctx.quadraticCurveTo(0, w * .5, -w, 0); ctx.fill()
  }
  ctx.restore()
}
function drawBurns(now: number) {
  maskCtx.clearRect(0, 0, width, height)
  const union = new Path2D(), boundaries: { burn: Burn; r: number }[] = []
  for (const b of burns) {
    const r = b.radius * (.25 + .75 * Math.min(1, b.age / 1.1)), path = new Path2D()
    b.outline.forEach((p, i) => { const x = b.x + p.x * r, y = b.y + p.y * r * b.stretch; if (i === 0) path.moveTo(x, y); else path.lineTo(x, y) })
    path.closePath(); union.addPath(path)
    maskCtx.globalAlpha = fade(b.life); maskCtx.fillStyle = '#d9d6ce'; maskCtx.fill(path); boundaries.push({ burn: b, r })
  }
  maskCtx.globalAlpha = 1
  if (!burns.length) return
  ctx.save()
  for (const [color, blur] of [['#854416d9', 24], ['#8b3d0bec', 10], ['#170b04', 3], ['#170b04', 3]] as const) {
    ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.drawImage(mask, 0, 0, width, height)
  }
  ctx.shadowBlur = 0
  for (const { burn: b, r } of boundaries) {
    ctx.globalAlpha = fade(b.life)
    for (let i = 0; i < b.outline.length; i += 9) {
      const p = b.outline[i]!
      if (maskCtx.isPointInPath(union, b.x + p.x * (r + 3), b.y + p.y * (r + 3) * b.stretch)) continue
      const flicker = .7 + .3 * Math.sin((reduced ? 0 : now * .006) + i + b.seed)
      tongue(b.x + p.x * r, b.y + p.y * r * b.stretch, (5 + b.radius * .1) * flicker, now, i + b.seed)
    }
  }
  ctx.restore()
}
const powerFor = (start: number) => .65 + Math.min((performance.now() - start) / 2000, 1) * 2.15
surface.addEventListener('pointerdown', e => {
  if (e.button !== 0) return
  surface.setPointerCapture(e.pointerId)
  const p = { x: e.clientX, y: e.clientY }; gestures.set(e.pointerId, { start: performance.now(), points: [p], current: p })
})
surface.addEventListener('pointermove', e => {
  const g = gestures.get(e.pointerId); if (!g) return
  const p = { x: e.clientX, y: e.clientY }, last = g.points[g.points.length - 1]!
  g.current = p
  if (Math.hypot(p.x - last.x, p.y - last.y) >= 5) g.points.push(p)
  if (g.points.length > 1800) g.points = g.points.filter((_, i) => i % 2 === 0)
})
surface.addEventListener('pointerup', e => {
  const g = gestures.get(e.pointerId); if (!g) return
  const end = { x: e.clientX, y: e.clientY }; g.points.push(end)
  const selected = [g.points[0]!]; let distance = 0
  for (let i = 1; i < g.points.length; i++) {
    const p = g.points[i]!, prev = g.points[i - 1]!, length = Math.hypot(p.x - prev.x, p.y - prev.y)
    if (!length) continue
    for (let along = 25 - distance; along <= length; along += 25) selected.push({ x: prev.x + (p.x - prev.x) * along / length, y: prev.y + (p.y - prev.y) * along / length })
    distance = (distance + length) % 25
  }
  const now = performance.now(), power = powerFor(g.start)
  if (selected.length === 1) queue.push({ ...end, power, at: now })
  else { const stride = Math.max(1, Math.ceil(selected.length / 100)), trail = selected.filter((_, i) => i % stride === 0); trail.push(end); trail.forEach((p, i) => queue.push({ ...p, power, at: now + i * 65 })) }
  queue = queue.slice(-300); gestures.delete(e.pointerId)
})
for (const name of ['pointercancel', 'lostpointercapture']) surface.addEventListener(name, e => gestures.delete((e as PointerEvent).pointerId))
surface.addEventListener('contextmenu', e => e.preventDefault())
let keyboardStart: number | undefined
surface.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!e.repeat) keyboardStart = performance.now() })
surface.addEventListener('keyup', e => { if ((e.key === 'Enter' || e.key === ' ') && keyboardStart !== undefined) { ignite(width / 2, height * .63, powerFor(keyboardStart)); keyboardStart = undefined } })
surface.addEventListener('blur', () => { keyboardStart = undefined })
addEventListener('blur', () => { gestures.clear(); keyboardStart = undefined })
document.addEventListener('visibilitychange', () => { if (document.hidden) { gestures.clear(); queue = []; sources = []; particles = [] } })
let previous = performance.now(), titleCarry = 0
function frame(now: number) {
  const elapsed = Math.max(0, (now - previous) / 1000), dt = Math.min(elapsed, .033); previous = now
  ctx.clearRect(0, 0, width, height)
  for (const b of burns) { b.life -= elapsed; b.age += elapsed }
  burns = burns.filter(b => b.life > 0)
  const pending: typeof queue = []
  for (const b of queue) { if (b.at <= now) ignite(b.x, b.y, b.power); else pending.push(b) }; queue = pending
  drawBurns(now)
  const scale = Math.min(1, title.width / 650), columns = Math.max(12, Math.floor(title.width / 27))
  for (let i = 0; i < columns; i++) tongue(title.left + (i + .5) / columns * title.width, title.top + title.height * (.72 - .14 * Math.sin(i * 2.7) ** 2), (30 + 17 * Math.sin(i * 4.3) ** 2) * scale, now, i * 3.1)
  titleCarry += dt * (reduced ? 16 : 85)
  while (titleCarry >= 1) {
    titleCarry--
    const f: Source = { x: rand(title.left + 8, title.right - 8), y: title.top + title.height * .65, power: .75 * scale, shape: 2, life: 1, carry: 0 }
    emit(f); if (Math.random() < .4) emit(f, true)
  }
  sources = sources.filter(f => f.life > 0)
  for (const f of sources) { f.life -= elapsed; f.carry += dt * (reduced ? 22 : 65) * fade(f.life); while (f.carry >= 1) { f.carry--; emit(f); if (Math.random() < .32) emit(f, true) } }
  for (const g of gestures.values()) {
    const p = g.current, radius = 10 + powerFor(g.start) * 13
    ctx.strokeStyle = '#a04e3770'; ctx.lineWidth = 1; ctx.setLineDash([2, 6]); ctx.beginPath()
    g.points.forEach((v, i) => i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = '#ed8a2722'; ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  }
  particles = particles.filter(p => p.life > 0).slice(-4000)
  for (const p of particles) {
    p.life -= elapsed; p.sourceLife -= elapsed; if (p.life <= 0) continue
    const age = 1 - Math.max(0, p.life / p.total)
    p.x += (p.vx + Math.sin(now * .004 + p.seed) * (p.smoke ? 14 : 9)) * dt; p.y += p.vy * dt; p.vy -= (p.smoke ? 3 : 20) * dt
    const size = p.smoke ? p.size * (1 + age * 2) : p.size * (1 - age * .75)
    ctx.globalAlpha = Math.min(1, age / .12) * fade(p.life, p.total * .8) * fade(p.sourceLife) * (p.smoke ? .65 : .88)
    ctx.drawImage(p.smoke ? smokeSprite : flameSprite, p.x - size, p.y - size * (p.smoke ? 1 : 1.7), size * 2, size * (p.smoke ? 2 : 3.4))
  }
  ctx.globalAlpha = 1; requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
