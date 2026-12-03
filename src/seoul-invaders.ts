import './seoul-invaders.css'
import { stations } from '../supabase/functions/_shared/subway.ts'
import type { ArrivalSnapshot, Station } from '../supabase/functions/_shared/subway.ts'
import { normalizeSupabaseProjectUrl } from './supabase-config.ts'
import { SubwayGame, monstersPerWave, waveGoal } from './seoul-invaders-engine.ts'
import { drawStation } from './seoul-invaders-art.ts'

document.title = 'SEOUL INVADERS — 서울 지하철 침공'
document.body.classList.add('seoul-invaders-page')
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#f3eedf')
const root = normalizeSupabaseProjectUrl(import.meta.env.VITE_SUPABASE_URL?.trim() ?? '')
const endpoint = root ? root + '/functions/v1/seoul-arrivals' : null
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="si-page">
  <header class="si-heading"><div><p class="si-eyebrow">SEOUL CITY · PLATFORM DEFENSE CLUB</p><h1>SEOUL <span>INVADERS</span><i>서울 지하철 침공</i></h1></div><div class="si-ticket"><span>오늘의 임무</span><strong>서울의 평범한 하루를 지켜라!</strong><small>한 역, 세 번의 침공, 그리고 작은 영웅.</small></div></header>
  <section class="si-controls" aria-label="게임 설정">
    <label for="si-station"><span class="si-label">출동할 역</span><select id="si-station">${stations.map(s => `<option value="${s.id}">${s.line}호선 · ${s.name}</option>`).join('')}</select></label>
    <span class="si-station-route" id="si-route"></span>
    <div class="si-control-buttons"><button id="si-sound" type="button" aria-pressed="false">소리 꺼짐</button><button id="si-pause" type="button" disabled>일시정지</button><button id="si-home" type="button">역 선택</button></div>
  </section>
  <section class="si-machine" aria-label="서울 지하철 침공 게임">
    <div class="si-hud">
      <div><span>SCORE · 점수</span><strong id="si-score">000000</strong></div>
      <div class="si-health"><span>HP · 체력 <b id="si-hp">100</b></span><meter id="si-health" min="0" max="100" low="25" optimum="100" value="100" aria-label="체력"></meter></div>
      <div class="si-progress"><span id="si-progress-label">작전 진행률 · 0%</span><progress id="si-progress" max="24" value="0" aria-label="작전 진행률"></progress><small id="si-wave">침공 0 / 3</small></div>
      <div class="si-next"><span>NEXT TRAIN · 다음 열차</span><strong id="si-next">출동 대기</strong></div>
    </div>
    <div class="si-screen">
      <canvas id="si-canvas" width="1200" height="600" tabindex="0" aria-label="횡스크롤 액션 게임. 방향키로 이동, 스페이스바로 공격, P 또는 Escape로 일시정지.">이 게임은 Canvas를 지원하는 브라우저가 필요합니다.</canvas>
      <div class="si-mode-badge" id="si-mode">출동 대기</div>
      <div class="si-overlay" id="si-overlay">
        <div class="si-start-card"><span class="si-card-tag" id="si-card-tag">지하철 평화 수호대 모집 중</span><h2 id="si-card-title">이번 역은,<br><em id="si-card-station">시청</em>입니다.</h2><p id="si-card-copy">열차 문이 열리면 귀여운 불청객이 우르르!<br>빵 방망이를 들고 승강장의 평화를 지켜 주세요.</p><div class="si-start-buttons"><button id="si-live" type="button">실시간 출동 <span>→</span></button><button id="si-practice" type="button">연습 모드로 놀기</button></div><p id="si-start-status" role="status">연습 모드는 가상 열차로 바로 시작해요.</p><button id="si-resume" type="button" hidden>계속하기</button></div>
      </div>
    </div>
    <div class="si-announcement"><span id="si-data-dot" aria-hidden="true"></span><p id="si-data-status" role="status">역을 고르고 출동해 주세요.</p><span id="si-updated"></span></div>
  </section>
  <div class="si-touch" aria-label="터치 게임 조작">
    <div class="si-dpad"><button data-key="ArrowLeft" aria-label="왼쪽 이동">←</button><div><button data-key="ArrowUp" aria-label="위로 이동">↑</button><button data-key="ArrowDown" aria-label="아래로 이동">↓</button></div><button data-key="ArrowRight" aria-label="오른쪽 이동">→</button></div>
    <button data-key="Space" class="si-attack-button" aria-label="공격">공격! <small>SPACE</small></button>
  </div>
  <section class="si-guide"><div><span class="si-label">HOW TO PLAY</span><p><kbd>← ↑ ↓ →</kbd> 이동 <kbd>SPACE</kbd> 공격 <kbd>P</kbd> 일시정지</p></div><p>열차 3대에서 나온 몬스터 <strong>24마리</strong>를 물리치면 성공!<br><span>열차가 없는 동안 승강장을 돌아다니며 다음 침공을 기다려요.</span></p></section>
  <details class="si-settings"><summary>실시간 연결 안내 및 데이터 출처</summary><p>실시간 모드는 서울시 도착정보를 약 20초마다 확인합니다. API의 진입·도착 알림에 맞춰 열차와 몬스터가 등장하며, 열차 이동은 게임용 애니메이션으로 표현합니다. 정보가 늦거나 운행이 종료되면 다음 알림을 기다립니다.</p><p>사이트 운영자: 기존 Supabase에 <code>seoul-arrivals</code> Edge Function을 배포하고 서울시 인증키를 Secret으로 설정해 주세요. 프로젝트의 <code>SEOUL-INVADERS-SETUP.md</code>에 순서대로 설명되어 있습니다.</p><a href="https://data.seoul.go.kr/dataList/OA-12764/F/1/datasetView.do" target="_blank" rel="noopener noreferrer">서울 열린데이터광장 · 실시간 지하철 도착정보</a><p>역명·노선색을 적용한 게임용 승강장입니다. 실제 역의 정확한 시설 배치나 교통 안내를 제공하지 않습니다.</p></details>
  <footer class="si-footer"><span>SEOUL INVADERS</span><span>작은 영웅들의 커다란 출근길.</span></footer>
  <p id="si-result-announcement" class="si-sr" role="status" aria-live="polite"></p>
</main>`

function el<T extends HTMLElement>(id: string) { return document.getElementById(id) as T }
const canvas = el<HTMLCanvasElement>('si-canvas'), ctx = canvas.getContext('2d')!
const stationSelect = el<HTMLSelectElement>('si-station')
const game = new SubwayGame()
let station: Station = stations[0]
const keys = new Set<string>(), touches = new Map<number, string>()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let sound = false, audio: AudioContext | null = null
let snapshot: ArrivalSnapshot | null = null
let dataError = '', lastSuccess = 0, starting = false, session = 0
let request: AbortController | null = null
let polling: ReturnType<typeof setTimeout> | undefined
let frame = 0, lastFrame = 0, lastHud = 0, resultShown = false
const liveButton = el<HTMLButtonElement>('si-live'), practiceButton = el<HTMLButtonElement>('si-practice')
const pauseButton = el<HTMLButtonElement>('si-pause')
const overlay = el('si-overlay'), resumeButton = el<HTMLButtonElement>('si-resume')

function tone(event: string) {
  if (!sound || !audio) return
  const oscillator = audio.createOscillator(), gain = audio.createGain()
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(event === 'hit' ? 160 : event === 'arrival' ? 660 : event === 'win' ? 880 : 390, audio.currentTime)
  oscillator.frequency.exponentialRampToValueAtTime(event === 'hit' ? 65 : 220, audio.currentTime + .14)
  gain.gain.setValueAtTime(.045, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .17)
  oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + .18)
}
game.onEvent = tone
function stopPolling() { clearTimeout(polling); request?.abort(); request = null }
function clearInput() { keys.clear(); touches.clear() }
function setStation() {
  station = stations.find(s => s.id === stationSelect.value) ?? stations[0]
  document.documentElement.style.setProperty('--si-line', station.color)
  el('si-route').textContent = `${station.previous} ← ${station.name} → ${station.next}`
  el('si-card-station').textContent = station.name
}
setStation()
stationSelect.addEventListener('change', setStation)
function checkSnapshot(value: unknown): ArrivalSnapshot {
  const data = value as ArrivalSnapshot
  if (!data || !Number.isFinite(data.fetchedAt) || !Array.isArray(data.arrivals) || data.arrivals.length > 20 || !data.arrivals.every(a => a && typeof a.id === 'string' && typeof a.code === 'string' && Number.isFinite(a.receivedAt) && (a.eta === null || Number.isFinite(a.eta)))) throw new Error('응답 형식을 확인할 수 없어요.')
  return data
}
async function fetchLive(token: number) {
  if (!endpoint) throw new Error('사이트의 Supabase 연결 주소가 아직 설정되지 않았어요. 연습 모드를 이용해 주세요.')
  const controller = new AbortController()
  request?.abort(); request = controller
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(endpoint + '?station=' + encodeURIComponent(station.id), { signal: controller.signal, credentials: 'omit' })
    if (!response.ok) {
      const messages: Record<number, string> = { 401: '중계 함수의 JWT 설정을 확인해 주세요.', 403: '중계 함수의 허용 사이트 주소를 확인해 주세요.', 404: '서울시 연결 함수가 아직 배포되지 않았어요.', 503: '서울시 인증키가 아직 설정되지 않았어요.', 502: '서울시 API 응답을 받지 못했어요. 인증키와 이용 한도를 확인해 주세요.' }
      throw new Error(messages[response.status] ?? '도착정보 연결이 잠시 원활하지 않아요.')
    }
    const next = checkSnapshot(await response.json())
    if (token !== session) return
    snapshot = next; lastSuccess = Date.now(); dataError = ''
    game.ingest(next)
  } catch (error) {
    if (token !== session) return
    dataError = error instanceof TypeError || controller.signal.aborted ? '연결 시간이 초과되었거나 네트워크 연결이 막혔어요. 연결 설정을 확인해 주세요.' : error instanceof Error ? error.message : '도착정보를 불러오지 못했어요.'
    throw new Error(dataError)
  } finally { clearTimeout(timeout); if (request === controller) request = null }
}
async function poll(token: number) {
  if (token !== session || !game.running || game.paused || game.mode !== 'live' || game.outcome !== 'playing' || document.hidden) return
  try { await fetchLive(token) } catch { /* Existing gameplay continues, with a visible connection warning. */ }
  if (token === session && game.running && !game.paused && game.outcome === 'playing') polling = setTimeout(() => void poll(token), dataError ? 30000 : 20000)
}
function showMenu() {
  session++; starting = false; stopPolling(); clearInput()
  game.running = false; game.paused = false
  snapshot = null; dataError = ''; lastSuccess = 0
  stationSelect.disabled = false; pauseButton.disabled = true
  liveButton.disabled = practiceButton.disabled = false
  liveButton.hidden = practiceButton.hidden = false; resumeButton.hidden = true; overlay.hidden = false
  el('si-card-tag').textContent = '지하철 평화 수호대 모집 중'
  el('si-card-title').innerHTML = '이번 역은,<br><em id="si-card-station"></em>입니다.'
  setStation()
  el('si-card-copy').textContent = '열차 문이 열리면 귀여운 불청객이 우르르! 빵 방망이로 승강장의 평화를 지켜 주세요.'
  el('si-start-status').textContent = '연습 모드는 가상 열차로 바로 시작해요.'
  el('si-mode').textContent = '출동 대기'
}
async function start(mode: 'practice' | 'live') {
  if (starting) return
  session++; const token = session
  stopPolling(); clearInput(); starting = true
  liveButton.disabled = practiceButton.disabled = true; stationSelect.disabled = true
  snapshot = null; dataError = ''; lastSuccess = 0
  game.running = false
  el('si-start-status').textContent = mode === 'live' ? '서울시 열차 도착정보를 확인하고 있어요…' : '연습 열차를 준비하고 있어요…'
  try {
    if (mode === 'live') await fetchLive(token)
    if (token !== session) return
    game.reset(mode); resultShown = false
    if (snapshot) game.ingest(snapshot)
    overlay.hidden = true; pauseButton.disabled = false; pauseButton.textContent = '일시정지'
    el('si-mode').textContent = mode === 'live' ? 'LIVE · 실제 도착정보' : 'PRACTICE · 가상 열차'
    canvas.focus({ preventScroll: true })
    if (mode === 'live') polling = setTimeout(() => void poll(token), 20000)
  } catch (error) {
    el('si-start-status').textContent = error instanceof Error ? error.message : '연결을 확인해 주세요.'
    stationSelect.disabled = false
  } finally {
    if (token === session) { starting = false; liveButton.disabled = practiceButton.disabled = false }
  }
}
function pause(value: boolean) {
  if (!game.running || game.outcome !== 'playing') return
  game.paused = value; clearInput()
  pauseButton.textContent = value ? '계속하기' : '일시정지'
  overlay.hidden = !value
  if (value) {
    session++
    stopPolling()
    el('si-card-tag').textContent = '잠깐 쉬어가요'
    el('si-card-title').textContent = '작전 일시정지'
    el('si-card-copy').textContent = '준비가 되면 다시 승강장으로 돌아오세요.'
    el('si-start-status').textContent = '실시간 모드는 재개할 때 새로운 도착정보를 확인해요.'
    liveButton.hidden = practiceButton.hidden = true; resumeButton.hidden = false
  } else {
    canvas.focus({ preventScroll: true })
    if (game.mode === 'live') void poll(session)
  }
}
liveButton.addEventListener('click', () => void start('live'))
practiceButton.addEventListener('click', () => void start('practice'))
pauseButton.addEventListener('click', () => pause(!game.paused))
resumeButton.addEventListener('click', () => pause(false))
el('si-home').addEventListener('click', showMenu)
el('si-sound').addEventListener('click', async () => {
  sound = !sound
  if (sound) {
    try { audio ??= new AudioContext(); await audio.resume(); tone('arrival') } catch { sound = false }
  }
  el('si-sound').textContent = sound ? '소리 켜짐' : '소리 꺼짐'
  el('si-sound').setAttribute('aria-pressed', String(sound))
})
canvas.addEventListener('keydown', event => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyP', 'Escape'].includes(event.code)) event.preventDefault()
  if ((event.code === 'KeyP' || event.code === 'Escape') && !event.repeat) pause(!game.paused)
  else keys.add(event.code)
})
window.addEventListener('keyup', event => keys.delete(event.code))
canvas.addEventListener('blur', clearInput)
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
  button.type = 'button'
  button.addEventListener('pointerdown', event => {
    event.preventDefault(); button.setPointerCapture(event.pointerId)
    touches.set(event.pointerId, button.dataset.key!); canvas.focus({ preventScroll: true })
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, e => touches.delete((e as PointerEvent).pointerId))
}
window.addEventListener('blur', () => { clearInput(); pause(true) })
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); stopPolling() } })
window.addEventListener('pagehide', () => { pause(true); stopPolling(); cancelAnimationFrame(frame); session++ })
window.addEventListener('pageshow', event => { if (event.persisted) { lastFrame = 0; frame = requestAnimationFrame(loop) } })

function updateHud() {
  const p = game.player, now = Date.now()
  el('si-score').textContent = String(game.score).padStart(6, '0')
  el('si-hp').textContent = String(p.hp)
  el<HTMLMeterElement>('si-health').value = p.hp
  el<HTMLProgressElement>('si-progress').value = game.kills
  el('si-progress-label').textContent = `작전 진행률 · ${Math.round(game.kills / (waveGoal * monstersPerWave) * 100)}%`
  el('si-wave').textContent = `침공 ${game.waves} / ${waveGoal} · 처치 ${game.kills} / 24`
  let eta = '출동 대기'
  let status: string = station.tagline
  if (game.running) {
    if (game.mode === 'practice') {
      eta = game.train ? '연습 열차 ' + (game.train.phase === 'leaving' ? '출발' : game.train.phase === 'stopped' ? '정차' : '진입') : game.waves >= waveGoal ? '마지막 몬스터!' : `${Math.max(0, Math.ceil(game.nextPractice - game.seconds))}초 후`
      status = '연습 모드 · 가상 열차입니다. 실제 열차 운행과 관계없어요.'
    } else {
      const fresh = lastSuccess > 0 && now - lastSuccess < 60000 && !dataError
      const arrivals = fresh ? snapshot?.arrivals.filter(a => a.code !== '2' && now - a.receivedAt < 90000) ?? [] : []
      const next = arrivals.find(a => a.eta !== null && a.eta > (now - snapshot!.fetchedAt) / 1000)
      eta = !fresh ? '정보 지연' : game.waves >= waveGoal ? '마지막 몬스터!' : next ? `${Math.ceil(Math.max(0, next.eta! - (now - snapshot!.fetchedAt) / 1000))}초 · ${next.direction}` : arrivals.some(a => a.code === '0' || a.code === '1') ? '열차 진입·도착' : '도착정보 대기'
      status = dataError || (arrivals.length ? '서울시 도착정보 연결됨 · 도착 알림에 맞춰 다음 침공이 시작됩니다.' : '현재 유효한 도착정보가 없어요. 다음 알림을 기다립니다. 운행 종료 시간일 수 있어요.')
      if (!fresh && !dataError) status = '도착정보가 지연되고 있어요. 새로운 알림을 기다립니다.'
    }
  }
  el('si-next').textContent = eta
  // Live regions only change when the sentence changes, not on every frame.
  if (el('si-data-status').textContent !== status) el('si-data-status').textContent = status
  el('si-data-dot').classList.toggle('si-live-dot', game.mode === 'live' && game.running && !dataError && now - lastSuccess < 60000)
  el('si-updated').textContent = game.mode === 'live' && lastSuccess ? `확인 ${new Date(lastSuccess).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''
}
function finish() {
  resultShown = true; stopPolling(); clearInput(); pauseButton.disabled = true
  overlay.hidden = false; resumeButton.hidden = true
  liveButton.hidden = practiceButton.hidden = false
  const won = game.outcome === 'won'
  el('si-card-tag').textContent = won ? 'MISSION CLEAR!' : '다음 출동을 준비해요'
  el('si-card-title').textContent = won ? '오늘의 서울도, 무사히!' : '잠깐, 간식 시간이 필요해!'
  el('si-card-copy').textContent = `점수 ${game.score.toLocaleString()} · 몬스터 ${game.kills} / 24마리. 다시 출동할 수 있어요.`
  el('si-start-status').textContent = '다른 역을 고르려면 위의 ‘역 선택’을 눌러 주세요.'
  el('si-result-announcement').textContent = won ? '작전 성공! 모든 몬스터를 물리쳤습니다.' : '체력이 모두 소진되었습니다. 다시 도전할 수 있습니다.'
  practiceButton.focus({ preventScroll: true })
}
function loop(timestamp: number) {
  const dt = lastFrame ? Math.min(.05, (timestamp - lastFrame) / 1000) : 0
  lastFrame = timestamp
  game.tick(dt, new Set([...keys, ...touches.values()]))
  drawStation(ctx, game, station, game.seconds, reducedMotion.matches)
  if (timestamp - lastHud > 200) { updateHud(); lastHud = timestamp }
  if (game.outcome !== 'playing' && !resultShown) finish()
  frame = requestAnimationFrame(loop)
}
frame = requestAnimationFrame(loop)
