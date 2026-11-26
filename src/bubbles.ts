import './style.css'

document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#050505')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="wrap" aria-label="뽁뽁이 놀이터">
  <div id="sheet" aria-label="클릭하거나 터치하고 드래그해서 뽁뽁이를 터뜨리세요."></div>
  <header><div class="brand"><span class="brand-dot"></span> LITTLE POP STUDIO</div><button id="sound" type="button" aria-pressed="true" aria-label="소리 끄기">소리 켜짐 <span>♪</span></button></header>
  <section class="intro" aria-hidden="true"><p>A LITTLE BREAK, ONE POP AT A TIME.</p><h1>톡, 터뜨리고.<br>잠깐, 쉬어가요.</h1><div>누르고, 쓸어보고, 다시 부풀 때까지.</div></section>
  <footer><span class="status-dot"></span><span>클릭 · 터치 · 드래그</span><span class="divider"></span><span>다시 부푸는 작은 즐거움</span><output id="count" aria-label="터뜨린 뽁뽁이 수">0 POPS</output></footer>
</main>`

const sheet = document.querySelector<HTMLDivElement>('#sheet')!
const countLabel = document.querySelector<HTMLOutputElement>('#count')!
const soundButton = document.querySelector<HTMLButtonElement>('#sound')!
type Bubble = { button: HTMLButtonElement; poppedAt: number | null; mine: boolean }
type Point = { x: number; y: number }
const bubbles = new Map<string, Bubble>()
const pointers = new Map<number, Point>()
const refillDuration = 6000
let columns = 0, rows = 0, cell = 68, count = 0, muted = false
let audio: AudioContext | undefined
let master: GainNode | undefined
let buffers: AudioBuffer[] = []

// Three distinct, local synthesized recordings: crisp snap, deep pop, and double crackle.
function prepareAudio() {
  if (!audio) {
    audio = new AudioContext()
    master = audio.createGain(); master.gain.value = .55
    const compressor = audio.createDynamicsCompressor()
    compressor.threshold.value = -14; compressor.ratio.value = 8
    master.connect(compressor); compressor.connect(audio.destination)
    buffers = [0, 1, 2].map(variant => {
      const duration = [.105, .16, .13][variant]!
      const buffer = audio!.createBuffer(1, Math.ceil(audio!.sampleRate * duration), audio!.sampleRate)
      const data = buffer.getChannelData(0)
      const frequency = [490, 180, 780][variant]!
      let phase = 0, low = 0
      for (let i = 0; i < data.length; i++) {
        const t = i / audio!.sampleRate
        const noise = Math.random() * 2 - 1
        low += (noise - low) * (variant === 1 ? .12 : .65)
        phase += 2 * Math.PI * frequency * Math.exp(-t * 35) / audio!.sampleRate
        const attack = Math.min(1, t / .0007)
        const body = Math.sin(phase) * Math.exp(-t * (variant === 1 ? 35 : 65))
        const crack = low * Math.exp(-t * (variant === 0 ? 100 : 60))
        const second = variant === 2 && t > .025 ? noise * .3 * Math.exp(-(t - .025) * 160) : 0
        data[i] = attack * (body * .55 + crack * .65 + second) * Math.min(1, (duration - t) / .006)
      }
      return buffer
    })
  }
  if (audio.state === 'suspended') void audio.resume().catch(() => {})
}
function popSound() {
  if (muted) return
  try {
    prepareAudio()
    const source = audio!.createBufferSource()
    source.buffer = buffers[Math.floor(Math.random() * 3)]!
    source.connect(master!)
    source.onended = () => source.disconnect()
    source.start()
  } catch { /* The visual interaction also works when device audio is unavailable. */ }
}
soundButton.addEventListener('click', () => {
  muted = !muted
  soundButton.setAttribute('aria-pressed', String(!muted))
  soundButton.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기')
  soundButton.innerHTML = `${muted ? '소리 꺼짐' : '소리 켜짐'} <span>${muted ? '♩' : '♪'}</span>`
  if (!muted) { try { prepareAudio() } catch { /* Optional device audio. */ } }
})
function restore(bubble: Bubble) {
  bubble.poppedAt = null
  bubble.mine = Math.random() < .08
  bubble.button.classList.remove('popped', 'surprise')
  bubble.button.style.animationDelay = ''
  bubble.button.setAttribute('aria-pressed', 'false')
  bubble.button.setAttribute('aria-label', '뽁뽁이 터뜨리기')
}
function pop(bubble: Bubble) {
  const now = performance.now()
  if (bubble.poppedAt !== null && now - bubble.poppedAt < refillDuration) return
  bubble.poppedAt = now
  bubble.button.classList.remove('popped', 'surprise')
  void bubble.button.offsetWidth
  bubble.button.style.animationDelay = '0s'
  bubble.button.classList.add('popped')
  if (bubble.mine) bubble.button.classList.add('surprise')
  bubble.button.setAttribute('aria-pressed', 'true')
  bubble.button.setAttribute('aria-label', bubble.mine ? '빨간 해골! 숨은 지뢰를 찾았어요. 다시 부풀어 오르는 중' : '다시 부풀어 오르는 중')
  count++
  countLabel.value = `${count.toLocaleString()} POPS`
  popSound()
}
function plasticTexture(col: number, row: number) {
  let seed = ((col + 1) * 73856093 ^ (row + 1) * 19349663) >>> 0
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  let folds = ''
  for (let i = 0; i < 6; i++) {
    const x = 9 + random() * 30, y = 8 + random() * 32
    const bx = x + (random() - .5) * 16, by = y + 5 + random() * 10
    const ex = bx + (random() - .5) * 17, ey = by + 3 + random() * 12
    folds += `<path d="M${x} ${y} Q${bx} ${by} ${ex} ${ey}" fill="none" stroke="white" stroke-width="${.35 + random() * 1.1}" opacity="${.17 + random() * .6}"/><path d="M${x + 1.4} ${y} L${bx + 1} ${by} ${ex} ${ey}" fill="none" stroke="black" stroke-width="1.3" opacity=".6"/>`
  }
  return `<svg class="plastic-texture" viewBox="0 0 60 60" aria-hidden="true"><g>${folds}</g><path d="M8 25 Q5 11 23 6 M35 6 Q51 8 54 23 M53 38 Q46 53 31 54 M22 52 Q8 48 7 38" fill="none" stroke="#fff" stroke-width="1.4" opacity=".52"/><path d="M13 13 L18 10 16 19 12 23Z M44 39 L48 34 46 46 39 49Z" fill="white" opacity=".6"/></svg>`
}
function layout() {
  const nextCell = innerWidth < 600 ? 46 : 60
  const nextColumns = Math.ceil(innerWidth / nextCell)
  const nextRows = Math.ceil(innerHeight / nextCell)
  if (nextCell === cell && nextColumns === columns && nextRows === rows) return
  columns = nextColumns; rows = nextRows; cell = nextCell
  sheet.style.setProperty('--cell', `${cell}px`)
  sheet.style.gridTemplateColumns = `repeat(${columns}, ${cell}px)`
  const previous = new Map(bubbles)
  bubbles.clear(); pointers.clear()
  const fragment = document.createDocumentFragment()
  for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
    const key = `${col}:${row}`
    let bubble = previous.get(key)
    if (!bubble) {
      const button = document.createElement('button')
      button.type = 'button'; button.className = 'bubble'
      button.innerHTML = `<span class="dome">${plasticTexture(col, row)}<span class="crease"></span></span><span class="mine-emoji" aria-hidden="true">💀</span>`
      button.style.setProperty('--turn', `${(col * 137.5 + row * 71.3) % 360}deg`)
      button.style.setProperty('--round', `${46 + (col * 3 + row * 7) % 9}% ${47 + (col * 7 + row * 3) % 7}% ${45 + (col + row * 3) % 10}% ${47 + (col * 2 + row) % 8}%`)
      button.setAttribute('aria-label', '뽁뽁이 터뜨리기'); button.setAttribute('aria-pressed', 'false')
      bubble = { button, poppedAt: null, mine: Math.random() < .08 }
      const current = bubble
      button.addEventListener('animationend', e => {
        if (e.animationName === 'refill') restore(current)
      })
      button.addEventListener('click', e => { if (e.detail === 0) pop(current) })
    }
    if (bubble.poppedAt !== null && performance.now() - bubble.poppedAt >= refillDuration) restore(bubble)
    bubbles.set(key, bubble); fragment.append(bubble.button)
  }
  sheet.replaceChildren(fragment)
  // Preserve progress when a resize reattaches the same buttons.
  for (const bubble of bubbles.values()) if (bubble.poppedAt !== null) {
    bubble.button.style.animationDelay = `-${(performance.now() - bubble.poppedAt) / 1000}s`
  }
}
function popAt(point: Point) {
  if (point.x < 0 || point.y < 0 || point.x >= innerWidth || point.y >= innerHeight) return
  const col = Math.floor(point.x / cell), row = Math.floor(point.y / cell)
  const dx = point.x - (col + .5) * cell, dy = point.y - (row + .5) * cell
  if (Math.hypot(dx, dy) > cell * .44) return
  const bubble = bubbles.get(`${col}:${row}`)
  if (bubble) pop(bubble)
}
sheet.addEventListener('pointerdown', e => {
  if (e.button !== 0) return
  e.preventDefault()
  sheet.setPointerCapture(e.pointerId)
  const point = { x: e.clientX, y: e.clientY }
  pointers.set(e.pointerId, point); popAt(point)
})
sheet.addEventListener('pointermove', e => {
  const previous = pointers.get(e.pointerId)
  if (!previous) return
  const samples = e.getCoalescedEvents?.() ?? []
  for (const sample of [...samples, e]) {
    const end = { x: sample.clientX, y: sample.clientY }
    const steps = Math.max(1, Math.ceil(Math.hypot(end.x - previous.x, end.y - previous.y) / 8))
    for (let i = 1; i <= steps; i++) popAt({ x: previous.x + (end.x - previous.x) * i / steps, y: previous.y + (end.y - previous.y) * i / steps })
    previous.x = end.x; previous.y = end.y
  }
})
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) sheet.addEventListener(name, e => pointers.delete((e as PointerEvent).pointerId))
sheet.addEventListener('contextmenu', e => e.preventDefault())
addEventListener('blur', () => pointers.clear())
addEventListener('resize', layout)
layout()
