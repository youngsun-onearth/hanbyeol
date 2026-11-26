import './dongri.css'

document.title = '슈 · 눈이 마주치는 작은 순간'
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#140d1c')
document.querySelector('meta[name="description"]')?.setAttribute('content', '분홍빛 구슬 동그리가 당신을 바라봐요. 마우스를 움직여 눈을 맞추고, 클릭하거나 터치해 윙크를 받아보세요.')
const eye = (side: string, x: number) => `
<g class="eye ${side}" style="--eye-x:${x}px">
  <path d="M${x - 39} 170 Q${x} 123 ${x + 39} 170 Q${x + 42} 219 ${x} 221 Q${x - 43} 219 ${x - 39} 170" fill="url(#white)" stroke="#be507c" stroke-width="2"/>
  <g clip-path="url(#clip-${side})"><g class="iris">
    <ellipse cx="${x}" cy="180" rx="27" ry="33" fill="url(#purple)"/>
    <ellipse cx="${x}" cy="175" rx="17" ry="24" fill="#34054b"/>
    <path d="M${x - 23} 194 Q${x} 216 ${x + 23} 194" fill="none" stroke="#d28adf" stroke-width="9" opacity=".9"/>
    <ellipse cx="${x - 13}" cy="161" rx="11" ry="15" fill="#fff"/>
    <circle cx="${x + 10}" cy="202" r="6" fill="#fff6f6"/>
  </g></g>
  <path d="M${x - 41} 169 Q${x - 5} 119 ${x + 40} 168" fill="none" stroke="#4d174d" stroke-width="5" stroke-linecap="round"/>
  <path d="M${x - 32} 153 l-10 -13 M${x + 30} 153 l12 -13 M${x + 36} 160 l14 -9" fill="none" stroke="#4d174d" stroke-width="3" stroke-linecap="round"/>
</g>`

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="dongri-page">
  <div class="ambient" aria-hidden="true"></div>
  <header class="dongri-heading"><p>A LITTLE EYE CONTACT</p><h1>안녕, 나는 동그리.</h1><div>네가 가는 곳마다, 내 시선도 함께.</div></header>
  <div class="theatre-scene">
  <div class="character-stage">
    <div class="floor-shadow" aria-hidden="true"></div>
    <svg class="character-legs" viewBox="-40 0 480 530" aria-hidden="true">
      <defs>
        <linearGradient id="leg-skin" x1="0" y1="0" x2="1" y2=".3">
          <stop stop-color="#b77a4b"/><stop offset=".2" stop-color="#f2ce9a"/>
          <stop offset=".48" stop-color="#fff0c9"/><stop offset=".72" stop-color="#f0c590"/><stop offset="1" stop-color="#bd8357"/>
        </linearGradient>
        <linearGradient id="leg-shade" x1="0" y1="0" x2="0" y2="1">
          <stop stop-color="#8c3c655c"/><stop offset=".5" stop-color="#a85c2520"/><stop offset="1" stop-color="#f9d9aa00"/>
        </linearGradient>
        <g id="bent-leg">
          <path d="M80 303 Q91 304 105 332 L33 418 L57 491 Q62 501 53 505 L28 507 Q19 507 16 497 L-12 422 Q-16 411 -7 401 L63 312 Q70 303 80 303Z" fill="url(#leg-skin)" stroke="#b07b59" stroke-width="2.5" stroke-linejoin="round"/>
          <path d="M80 303 Q91 304 105 332 L33 418 L57 491 Q62 501 53 505 L28 507 Q19 507 16 497 L-12 422 Q-16 411 -7 401 L63 312 Q70 303 80 303Z" fill="url(#leg-shade)"/>
          <path d="M69 326 L4 409 Q0 415 3 424 L27 485" fill="none" stroke="#fff2d1" stroke-width="9" stroke-linecap="round" opacity=".65"/>
          <path d="M30 419 L50 486" fill="none" stroke="#ba8052" stroke-width="3" stroke-linecap="round" opacity=".35"/>
        </g>
      </defs>
      <use href="#bent-leg"/>
      <use href="#bent-leg" transform="translate(400 0) scale(-1 1)"/>
    </svg>
    <button class="orb" type="button" aria-label="동그리에게 윙크 부탁하기">
      <span class="orb-gloss" aria-hidden="true"></span>
      <svg class="face" viewBox="0 0 400 400" aria-hidden="true">
        <defs>
          <radialGradient id="purple" cx=".45" cy=".85" r=".9"><stop stop-color="#b659c8"/><stop offset=".6" stop-color="#7f248f"/><stop offset="1" stop-color="#4b075d"/></radialGradient>
          <linearGradient id="white" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff2e8"/></linearGradient>
          <linearGradient id="lip" x2="0" y2="1"><stop stop-color="#ffa6ce"/><stop offset=".5" stop-color="#fff0e5"/><stop offset="1" stop-color="#f294b9"/></linearGradient>
          <clipPath id="clip-left"><path d="M86 170 Q125 123 164 170 Q167 219 125 221 Q82 219 86 170"/></clipPath>
          <clipPath id="clip-right"><path d="M236 170 Q275 123 314 170 Q317 219 275 221 Q232 219 236 170"/></clipPath>
          <filter id="soft"><feGaussianBlur stdDeviation="7"/></filter>
        </defs>
        <ellipse cx="104" cy="230" rx="27" ry="12" fill="#ed207d" opacity=".4" filter="url(#soft)"/>
        <ellipse cx="298" cy="230" rx="27" ry="12" fill="#ed207d" opacity=".4" filter="url(#soft)"/>
        <path d="M87 133 Q119 114 153 130 M247 130 Q279 114 312 133" stroke="#bd476a" fill="none" stroke-width="3" stroke-linecap="round"/>
        ${eye('left', 125)}${eye('right', 275)}
        <path class="wink-lid lid-left" transform="translate(400 0) scale(-1 1)" d="M238 183 Q275 158 313 183 M304 177 l12 -10 M308 180 l14 -5" fill="none" stroke="#531346" stroke-width="5" stroke-linecap="round"/>
        <path class="wink-lid lid-right" d="M238 183 Q275 158 313 183 M304 177 l12 -10 M308 180 l14 -5" fill="none" stroke="#531346" stroke-width="5" stroke-linecap="round"/>
        <path d="M200 183 Q214 212 205 230 Q194 226 189 234" fill="none" stroke="#ce2869" stroke-width="3" stroke-linecap="round"/>
        <path d="M165 261 Q184 259 194 249 Q201 258 207 252 Q221 264 236 263 Q230 298 200 299 Q172 298 165 261" fill="url(#lip)" stroke="#ce4b82" stroke-width="2.5"/>
        <path d="M178 269 Q190 263 201 270 Q214 263 225 269 Q201 289 178 269" fill="#c9164a"/>
        <ellipse cx="215" cy="287" rx="4" ry="5" fill="#fff8f2"/>
      </svg>
      <span class="orb-rim" aria-hidden="true"></span>
    </button>
    <span class="wink-spark" aria-hidden="true">✦</span>
  </div>
  </div>
  <footer class="dongri-footer"><span>↗ 마우스를 움직여 눈 맞추기</span><i></i><span>✧ 클릭 · 터치하면 윙크</span></footer>
</main>`

const orb = document.querySelector<HTMLButtonElement>('.orb')!
const face = document.querySelector<SVGSVGElement>('.face')!
const irises = document.querySelectorAll<SVGGElement>('.iris')
const stage = document.querySelector<HTMLDivElement>('.character-stage')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let targetX = 0, targetY = 0, gazeX = 0, gazeY = 0
let bounds = orb.getBoundingClientRect()
let winkTimer: ReturnType<typeof setTimeout> | undefined
const clamp = (n: number) => Math.max(-1, Math.min(1, n))
function look(x: number, y: number) {
  targetX = clamp((x - bounds.left - bounds.width / 2) / Math.max(160, innerWidth * .38))
  targetY = clamp((y - bounds.top - bounds.height / 2) / Math.max(160, innerHeight * .35))
}
function wink(side: 'left' | 'right' = 'right') {
  clearTimeout(winkTimer)
  stage.classList.remove('winking', 'wink-left', 'wink-right')
  void stage.offsetWidth
  stage.classList.add('winking', `wink-${side}`)
  winkTimer = setTimeout(() => stage.classList.remove('winking', 'wink-left', 'wink-right'), 720)
}
addEventListener('pointermove', e => look(e.clientX, e.clientY), { passive: true })
document.querySelector('.dongri-page')!.addEventListener('pointerdown', event => {
  const e = event as PointerEvent
  if (e.button !== 0) return
  look(e.clientX, e.clientY)
  wink(e.clientX < bounds.left + bounds.width / 2 ? 'left' : 'right')
})
orb.addEventListener('click', e => { if (e.detail === 0) { targetX = 0; targetY = 0; wink() } })
addEventListener('resize', () => { bounds = orb.getBoundingClientRect() })
addEventListener('blur', () => { targetX = 0; targetY = 0 })
document.addEventListener('pointerleave', () => { targetX = 0; targetY = 0 })
let previous = performance.now()
function animate(now: number) {
  const dt = Math.min((now - previous) / 1000, .1); previous = now
  const smooth = reduced ? 1 : 1 - Math.exp(-dt * 10)
  gazeX += (targetX - gazeX) * smooth; gazeY += (targetY - gazeY) * smooth
  // Project the turn in 2D so no part of the face rotates behind the sphere surface.
  // Percentage movement stays inside the sphere at every responsive character size.
  face.style.transform = `translate(${gazeX * 3.5}%, ${gazeY * 2.5}%) scale(${1 - Math.abs(gazeX) * .035}, ${1 - Math.abs(gazeY) * .025}) rotate(${gazeX * gazeY * .7}deg)`
  irises.forEach(iris => iris.setAttribute('transform', `translate(${gazeX * 5} ${gazeY * 2})`))
  orb.style.setProperty('--shine-x', `${31 + gazeX * 3}%`)
  orb.style.setProperty('--shine-y', `${22 + gazeY * 2}%`)
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
