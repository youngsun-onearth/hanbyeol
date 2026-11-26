import './typing.css'
import { circleHitsLetter, escapeTarget } from './typing-physics'
import type { FallingLetter } from './typing-physics'
import { analyzeWordInput, inputTokens, createKoreanWordDeck } from './typing-words'

document.title = '타이핑'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#173b31')
document.querySelector('meta[name="description"]')?.setAttribute('content', '머리 위에서 내려오는 한글 단어를 완성하면 캐릭터가 피하는 타이핑 게임.')
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="typing-page">
  <canvas id="typing-canvas" tabindex="0" aria-label="머리 위에서 내려오는 한글 단어를 입력하세요. 단어를 완성하면 캐릭터가 피합니다."></canvas>
  <div id="typing-word" class="typing-word" aria-label="입력할 단어"></div>
  <button id="typing-keyboard" type="button" aria-label="화면 키보드 열기" title="화면 키보드 열기">⌨️</button>
  <input id="typing-input" type="text" inputmode="text" lang="ko" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="내려오는 한글 단어 입력" />
  <div class="typing-end" hidden role="dialog" aria-modal="true" aria-labelledby="typing-end-title"><div class="typing-end-card"><h1 id="typing-end-title">게임 종료</h1><button id="typing-restart" type="button">다시 시작</button></div></div>
</main>`
const canvas = document.querySelector<HTMLCanvasElement>('#typing-canvas')!
const ctx = canvas.getContext('2d')!
const page = document.querySelector<HTMLElement>('.typing-page')!
const input = document.querySelector<HTMLInputElement>('#typing-input')!
const keyboard = document.querySelector<HTMLButtonElement>('#typing-keyboard')!
const endPanel = document.querySelector<HTMLDivElement>('.typing-end')!
const restart = document.querySelector<HTMLButtonElement>('#typing-restart')!
const wordPrompt = document.querySelector<HTMLDivElement>('#typing-word')!
const colors = ['#f5bd5b', '#ed8b8f', '#87b7c1', '#a695d0', '#a9c37c', '#d89c6c']
const gravity = 105, maxSpeed = 360
let width = 0, height = 0, ground = 0, letters: FallingLetter[] = [], ended = false
let personX = 0, personVX = 0, targetX = 0, phase = 0
let previous = performance.now()
let currentLetter: FallingLetter | undefined
let avoided = new WeakSet<FallingLetter>()
let wordDeck = createKoreanWordDeck()
let currentWord = wordDeck.next()!, lastAccepted = '', switchingWord = false, composing = false
const wordFont = 'Arial, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif'
function renderWord(value = input.value) {
  const matched = analyzeWordInput(currentWord, value).matched
  let offset = 0
  wordPrompt.replaceChildren(...[...currentWord].map(character => {
    const tokens = inputTokens(character), count = Math.max(0, Math.min(tokens.length, matched - offset))
    offset += tokens.length
    const cell = document.createElement('span'); cell.className = 'word-character'
    const glyph = document.createElement('span'); glyph.className = 'word-glyph'; glyph.textContent = character
    glyph.style.setProperty('--matched', `${count / tokens.length * 100}%`)
    cell.append(glyph)
    if (/^[가-힣]$/.test(character)) {
      const jamo = document.createElement('span'); jamo.className = 'word-jamo'; jamo.setAttribute('aria-hidden', 'true')
      tokens.forEach((token, i) => { const unit = document.createElement('span'); unit.textContent = token; if (i < count) unit.className = 'entered'; jamo.append(unit) })
      cell.append(jamo)
    }
    return cell
  }))
  wordPrompt.setAttribute('aria-label', `입력할 단어: ${currentWord}`)
}
function resize() {
  const oldWidth = width, oldHeight = height
  width = page.clientWidth; height = page.clientHeight; ground = height - 34
  const dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  personX = oldWidth ? personX / oldWidth * width : width / 2
  personX = Math.max(25, Math.min(width - 25, personX))
  targetX = Math.max(24, Math.min(width - 24, oldWidth ? targetX / oldWidth * width : personX))
  if (oldWidth && oldHeight) for (const letter of letters) { letter.x *= width / oldWidth; letter.y *= height / oldHeight }
}
new ResizeObserver(resize).observe(page)
resize()
function spawnWord(text: string) {
  if (ended || document.hidden) return
    let size = 42 + Math.random() * 8
    ctx.font = `900 ${size}px ${wordFont}`
    const measured = ctx.measureText(text)
    size *= Math.min(1, width * .6 / measured.width)
    const halfHeight = size * .44
    ctx.font = `900 ${size}px ${wordFont}`
    const actualHalfWidth = Math.max(11, ctx.measureText(text).width / 2)
    // The next word falls above where the person will finish the requested dodge.
    const extent = Math.hypot(actualHalfWidth, halfHeight)
    currentLetter = { x: Math.max(extent + 4, Math.min(width - extent - 4, targetX)), y: -extent - 20,
      vx: 0, vy: 20, angle: (Math.random() - .5) * .18,
      spin: (Math.random() < .5 ? -1 : 1) * (.08 + Math.random() * .12), halfWidth: actualHalfWidth, halfHeight,
      text, color: colors[Math.floor(Math.random() * colors.length)]! }
    letters.push(currentLetter)
}
function receiveInput(isComposing = false) {
  if (ended || switchingWord) return
  const result = analyzeWordInput(currentWord, input.value)
  if (result.complete) {
    switchingWord = true
    const refocus = document.activeElement === input
    // Finishing the Korean syllable must not wait for Enter or another keystroke.
    // End the old IME session before clearing its text and selecting the next word.
    if (isComposing || composing) input.blur()
    composing = false; input.value = ''; lastAccepted = ''
    if (currentLetter) {
      avoided.add(currentLetter)
      targetX = escapeTarget(personX, width, currentLetter)
    }
    const next = wordDeck.next()
    if (next) { currentWord = next; spawnWord(currentWord); renderWord('') }
    else gameOver('모든 단어 완료')
    queueMicrotask(() => { switchingWord = false; if (refocus && !ended) input.focus({ preventScroll: true }) })
    return
  }
  if (result.valid) lastAccepted = input.value
  else if (!isComposing) input.value = lastAccepted
  renderWord()
}
addEventListener('keydown', e => {
  if (ended || e.target === input || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
  if (e.key === 'Process' || e.key === 'Unidentified') { input.focus({ preventScroll: true }); return }
  if (!/^[a-zㄱ-ㅎㅏ-ㅣ가-힣]$/i.test(e.key) && e.key !== 'Backspace') return
  e.preventDefault(); input.focus({ preventScroll: true })
  input.value = e.key === 'Backspace' ? [...input.value].slice(0, -1).join('') : input.value + e.key
  receiveInput()
})
input.addEventListener('compositionstart', () => { composing = true })
input.addEventListener('input', e => receiveInput((e as InputEvent).isComposing || composing))
input.addEventListener('compositionend', () => { composing = false; receiveInput() })
input.addEventListener('paste', e => e.preventDefault())
input.addEventListener('drop', e => e.preventDefault())
input.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault() })
canvas.addEventListener('pointerdown', () => { if (!ended) input.focus({ preventScroll: true }) })
keyboard.addEventListener('click', () => { if (!ended) input.focus({ preventScroll: true }) })
function gameOver(title = '게임 종료') {
  if (ended) return
  ended = true; personVX = 0; input.blur(); keyboard.disabled = true; wordPrompt.hidden = true
  canvas.tabIndex = -1; endPanel.hidden = false
  document.querySelector('#typing-end-title')!.textContent = title
  restart.focus({ preventScroll: true })
}
restart.addEventListener('click', () => {
  ended = false; letters = []; currentLetter = undefined; avoided = new WeakSet(); personX = width / 2; personVX = 0; targetX = personX; phase = 0
  endPanel.hidden = true; keyboard.disabled = false; canvas.tabIndex = 0; input.value = ''; lastAccepted = ''; composing = false; switchingWord = false
  wordDeck = createKoreanWordDeck(); currentWord = wordDeck.next()!; spawnWord(currentWord); wordPrompt.hidden = false; renderWord(''); previous = performance.now(); input.focus({ preventScroll: true })
})
function update(dt: number) {
  if (ended) return
  const desired = Math.max(-maxSpeed, Math.min(maxSpeed, (targetX - personX) * 7))
  const acceleration = 2400 * dt
  personVX += Math.max(-acceleration, Math.min(acceleration, desired - personVX))
  personX = Math.max(24, Math.min(width - 24, personX + personVX * dt))
  phase += Math.abs(personVX) * dt * .065
  for (const letter of letters) {
    letter.vy += gravity * dt; letter.x += letter.vx * dt; letter.y += letter.vy * dt; letter.angle += letter.spin * dt
    const extent = Math.hypot(letter.halfWidth, letter.halfHeight)
    if (letter.x < extent) { letter.x = extent; letter.vx = Math.abs(letter.vx) * .8 }
    else if (letter.x > width - extent) { letter.x = width - extent; letter.vx = -Math.abs(letter.vx) * .8 }
    // Three circles approximate the visible head, torso, and hips; rotation is accounted for.
    if (!avoided.has(letter) && (circleHitsLetter(personX, ground - 76, 13, letter) || circleHitsLetter(personX, ground - 49, 12, letter) || circleHitsLetter(personX, ground - 27, 10, letter))) { gameOver(); break }
  }
  letters = letters.filter(letter => letter.y < height + 130)
}
function line(points: number[], color: string, thickness: number) {
  ctx.strokeStyle = color; ctx.lineWidth = thickness; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath()
  for (let i = 0; i < points.length; i += 2) { if (i === 0) ctx.moveTo(points[i]!, points[i + 1]!); else ctx.lineTo(points[i]!, points[i + 1]!) }; ctx.stroke()
}
function drawPerson() {
  const moving = Math.min(1, Math.abs(personVX) / 100), stride = Math.sin(phase) * 10 * moving
  const threat = currentLetter
  const lookX = threat ? Math.max(-3, Math.min(3, (threat.x - personX) / 35)) : 0
  const bob = moving * Math.sin(phase * 2) * 1.5
  ctx.save(); ctx.translate(personX, ground + bob)
  ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(0, 3, 24, 5, 0, 0, Math.PI * 2); ctx.fill()
  line([-6, -27, -8 + stride * .5, -14, -8 - stride, -2], '#5e86a1', 8)
  line([6, -27, 8 - stride * .5, -14, 8 + stride, -2], '#86a6be', 8)
  line([-9 - stride, -1, -2 - stride, -1], '#dfe3d9', 5); line([7 + stride, -1, 14 + stride, -1], '#dfe3d9', 5)
  line([-11, -55, -18 - stride * .6, -43, -15 + stride * .5, -33], '#efc29f', 6)
  line([11, -55, 18 + stride * .6, -43, 15 - stride * .5, -33], '#efc29f', 6)
  ctx.fillStyle = '#e5a457'; ctx.beginPath(); ctx.roundRect(-13, -63, 26, 35, [9, 9, 6, 6]); ctx.fill()
  ctx.fillStyle = '#f3cba8'; ctx.fillRect(-4, -69, 8, 10)
  ctx.beginPath(); ctx.ellipse(0, -77, 14, 16, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#493a30'; ctx.beginPath(); ctx.ellipse(0, -84, 14, 10, -.12, Math.PI, Math.PI * 2); ctx.lineTo(13, -80); ctx.quadraticCurveTo(3, -90, -13, -78); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#fff9ed'
  for (const x of [-5.5, 5.5]) { ctx.beginPath(); ctx.ellipse(x, -79, 4.5, 5.7, 0, 0, Math.PI * 2); ctx.fill() }
  ctx.fillStyle = '#33312c'
  for (const x of [-5.5, 5.5]) { ctx.beginPath(); ctx.arc(x + lookX, -81, 2, 0, Math.PI * 2); ctx.fill() }
  line([-8, -87, -3, -88], '#57402d', 1.5); line([3, -88, 8, -87], '#57402d', 1.5)
  ctx.strokeStyle = '#a46a53'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -68, ended ? 3 : 2, 0, Math.PI * 2); ctx.stroke()
  ctx.restore()
}
function draw() {
  ctx.clearRect(0, 0, width, height)
  ctx.strokeStyle = '#ffffff18'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, ground + 6); ctx.lineTo(width, ground + 6); ctx.stroke()
  drawPerson()
  for (const letter of letters) {
    if (letter === currentLetter && !ended) continue
    ctx.save(); ctx.translate(letter.x, letter.y); ctx.rotate(letter.angle)
    const size = letter.halfHeight / .44
    ctx.font = `900 ${size}px ${wordFont}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#0005'; ctx.fillText(letter.text, 3, 5)
    ctx.lineWidth = 1.4; ctx.strokeStyle = '#ffffff4d'; ctx.fillStyle = letter.color
    ctx.fillText(letter.text, 0, 0); ctx.strokeText(letter.text, 0, 0); ctx.restore()
  }
  if (currentLetter && !ended) {
    wordPrompt.style.left = `${currentLetter.x}px`
    wordPrompt.style.top = `${currentLetter.y}px`
    wordPrompt.style.fontSize = `${currentLetter.halfHeight / .44}px`
    wordPrompt.style.transform = `translate(-50%, -50%) rotate(${currentLetter.angle}rad)`
  }
}
document.addEventListener('visibilitychange', () => { previous = performance.now() })
function frame(now: number) {
  const dt = Math.min(.05, Math.max(0, (now - previous) / 1000)); previous = now
  if (!document.hidden) {
    let remaining = dt
    while (remaining > 0) { const step = Math.min(1 / 120, remaining); update(step); remaining -= step }
    draw()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
renderWord('')
spawnWord(currentWord)
if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true })
