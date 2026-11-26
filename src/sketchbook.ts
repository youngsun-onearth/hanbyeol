import './sketchbook.css'

document.title = '스케치북'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#fff8e9')
document.querySelector('meta[name="description"]')?.setAttribute('content', '자석 펜으로 철가루를 모아 그리는 스케치북.')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="sketch-page" aria-label="자석 스케치북">
  <div class="magnetic-board">
    <img class="board-photo" src="${import.meta.env.BASE_URL}sketchbook-board.png" alt="주황색 몸체와 연두색 테두리의 강아지 자석 그림판" draggable="false" />
    <div class="drawing-surface"><canvas id="magnet-screen" width="800" height="480" aria-label="자석 그림판. 마우스나 손가락을 누른 채 움직여 그리세요."></canvas></div>
    <div class="eraser-track"><button id="erase" type="button" aria-label="그림 지우기" title="그림 지우기"></button></div>
  </div>
  <div class="magnet-pen" aria-hidden="true"><img src="${import.meta.env.BASE_URL}sketchbook-pen.png" alt="" draggable="false" /></div>
</main>`
const page = document.querySelector<HTMLElement>('.sketch-page')!
const screen = document.querySelector<HTMLCanvasElement>('#magnet-screen')!
const ctx = screen.getContext('2d')!
const ink = document.createElement('canvas'); ink.width = screen.width; ink.height = screen.height
const inkCtx = ink.getContext('2d')!
const pen = document.querySelector<HTMLDivElement>('.magnet-pen')!
const eraser = document.querySelector<HTMLButtonElement>('#erase')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const storageKey = 'magnetic-sketchbook-v1'
type Point = { x: number; y: number }
type Filing = { x: number; y: number; sx: number; sy: number; size: number; born: number; color: string }
let filings: Filing[] = []
let stroke: { id: number; last: Point } | undefined
let dirty = false, clearing = false, eraseProgress = 0, interacted = false
let previous = performance.now()
function movePen(x: number, y: number) {
  pen.style.left = `${x}px`; pen.style.top = `${y}px`; pen.classList.add('visible')
}
function dockPen() { const r = screen.getBoundingClientRect(); movePen(r.right - r.width * .05, r.bottom - r.height * .18) }
function position(e: PointerEvent): Point {
  const r = screen.getBoundingClientRect()
  return { x: Math.max(0, Math.min(800, (e.clientX - r.left) / r.width * 800)), y: Math.max(0, Math.min(480, (e.clientY - r.top) / r.height * 480)) }
}
function addFilings(a: Point, b: Point) {
  interacted = true
  dirty = true
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 1.7))
  const now = performance.now()
  for (let i = 0; i <= steps; i++) {
    const x = a.x + (b.x - a.x) * i / steps, y = a.y + (b.y - a.y) * i / steps
    for (let j = 0; j < 7; j++) {
      const angle = Math.random() * Math.PI * 2, distance = Math.random() * 3
      const px = x + Math.cos(angle) * distance, py = y + Math.sin(angle) * distance
      filings.push({ x: px, y: py, sx: px + Math.cos(angle) * (6 + Math.random() * 14), sy: py + Math.sin(angle) * (6 + Math.random() * 14), size: .5 + Math.random() * 1.15, born: now, color: ['#343b38', '#4c5350', '#686e65', '#434a42'][Math.floor(Math.random() * 4)]! })
    }
  }
}
function save() { try { localStorage.setItem(storageKey, ink.toDataURL()) } catch { /* Drawing works without browser storage. */ } }
function finishStroke() { stroke = undefined; pen.classList.remove('drawing') }
addEventListener('pointermove', e => {
  if ((e.target as Element | null)?.closest('.page-navigation')) { pen.classList.remove('visible'); return }
  movePen(e.clientX, e.clientY)
}, { passive: true })
screen.addEventListener('pointerdown', e => {
  if (e.button !== 0 || stroke || clearing) return
  e.preventDefault(); screen.setPointerCapture(e.pointerId)
  const p = position(e); stroke = { id: e.pointerId, last: p }
  movePen(e.clientX, e.clientY); pen.classList.add('drawing'); addFilings(p, p)
})
screen.addEventListener('pointermove', e => {
  if (stroke?.id !== e.pointerId || clearing) return
  for (const sample of [...(e.getCoalescedEvents?.() ?? []), e]) {
    const p = position(sample); addFilings(stroke.last, p); stroke.last = p
  }
})
screen.addEventListener('pointerup', e => {
  if (stroke?.id !== e.pointerId) return
  addFilings(stroke.last, position(e)); finishStroke()
})
for (const name of ['pointercancel', 'lostpointercapture']) screen.addEventListener(name, e => { if ((e as PointerEvent).pointerId === stroke?.id) finishStroke() })
screen.addEventListener('contextmenu', e => e.preventDefault())
addEventListener('blur', finishStroke)
document.addEventListener('pointerleave', () => { if (!stroke) pen.classList.remove('visible') })
addEventListener('resize', dockPen)
eraser.addEventListener('click', () => {
  interacted = true
  finishStroke(); filings = []; clearing = true; eraseProgress = 0; eraser.disabled = true; page.classList.add('erasing')
})
try {
  const saved = localStorage.getItem(storageKey)
  if (saved) { const image = new Image(); image.onload = () => { if (!interacted) inkCtx.drawImage(image, 0, 0) }; image.src = saved }
} catch { /* Optional local persistence. */ }
function frame(now: number) {
  const dt = Math.min(.05, (now - previous) / 1000); previous = now
  ctx.clearRect(0, 0, 800, 480)
  if (clearing) {
    const oldX = (1 - eraseProgress) * 800
    eraseProgress = reduced ? 1 : Math.min(1, eraseProgress + dt * 1.7)
    const newX = (1 - eraseProgress) * 800
    inkCtx.clearRect(newX - 3, 0, oldX - newX + 6, 480)
    if (eraseProgress >= 1) { inkCtx.clearRect(0, 0, 800, 480); clearing = false; eraser.disabled = false; page.classList.remove('erasing'); eraser.style.left = ''; dirty = false; save() }
  }
  const pending: Filing[] = []
  for (const f of filings) {
    const t = reduced ? 1 : Math.min(1, (now - f.born) / 170)
    if (t >= 1) { inkCtx.fillStyle = f.color; inkCtx.fillRect(f.x, f.y, f.size, f.size) }
    else pending.push(f)
  }
  filings = pending
  ctx.drawImage(ink, 0, 0)
  for (const f of filings) {
    const t = Math.min(1, (now - f.born) / 170), ease = 1 - (1 - t) ** 3
    ctx.globalAlpha = .15 + .85 * t; ctx.fillStyle = f.color
    ctx.fillRect(f.sx + (f.x - f.sx) * ease, f.sy + (f.y - f.sy) * ease, f.size, f.size)
  }
  ctx.globalAlpha = 1
  if (dirty && !stroke && !filings.length) { save(); dirty = false }
  requestAnimationFrame(frame)
}
dockPen(); requestAnimationFrame(frame)

