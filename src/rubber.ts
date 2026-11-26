import './rubber.css'
import { RubberTracker } from './rubber-tracker'

document.title = '고무 인간'
document.body.className = 'rubber-body'
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `<main class="rubber-page"><video autoplay playsinline muted></video><canvas aria-label="고무처럼 늘어나는 얼굴 영상"></canvas><header><small>PLAY WITH YOUR FACE</small><h1>고무 인간</h1><p>얼굴 위에서 엄지와 검지를 맞대고<br>잡아당겨 보세요. 놓으면 탱글하게 돌아와요.</p></header><div class="rubber-panel"><span class="rubber-status" role="status">카메라를 켜고 시작해 보세요</span><button type="button">카메라 시작</button></div></main>`
const video = document.querySelector('video')!
const canvas = document.querySelector('canvas')!
const ctx = canvas.getContext('2d')!
const frame = document.createElement('canvas')
const source = frame.getContext('2d')!
const sampleCanvas = document.createElement('canvas')
sampleCanvas.width = 1; sampleCanvas.height = 1
const sampleContext = sampleCanvas.getContext('2d', { willReadFrequently: true })!
const button = document.querySelector<HTMLButtonElement>('.rubber-panel button')!
const status = document.querySelector<HTMLElement>('.rubber-status')!
type Point = { x: number; y: number }
const contour = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
let face: Point[] = [], hands: Point[][] = [], stream: MediaStream | undefined
let tracker: RubberTracker | undefined, worker: Worker | undefined
let trackingReady = false, trackingBusy = false, session = 0
let rawFace: Point[] = [], rawHands: Point[][] = [], lastSample = 0, trackingChanged = false
function acceptTracking(result: { face: Point[]; hands: Point[][] }) { rawFace = result.face; rawHands = result.hands; trackingBusy = false; trackingChanged = true }
async function startTracking(token: number) {
  const base = new URL(import.meta.env.BASE_URL, location.href).href
  const fallback = async () => {
    worker?.terminate(); worker = undefined
    if (token !== session) return
    const next = new RubberTracker(); tracker = next; await next.init(base)
    if (token !== session) { next.close(); return }
    trackingReady = true; trackingBusy = false
  }
  if (typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') { await fallback(); return }
  await new Promise<void>((resolve, reject) => {
    let settled = false, failing = false
    const fail = (error: unknown) => {
      if (failing || token !== session) return
      console.warn('[고무 인간] 워커를 사용할 수 없어 호환 모드로 전환합니다.', error)
      failing = true; clearTimeout(timeout)
      if (settled) { trackingReady = false; void fallback().catch(e => { console.error('[고무 인간] 추적 오류', e); status.textContent = '인식을 시작하지 못했어요. 페이지를 새로고침해 주세요.' }); return }
      settled = true; fallback().then(resolve, reject)
    }
    const timeout = setTimeout(() => fail(Error('Worker initialization timed out')), 15000)
    try {
      worker = new Worker(new URL('./rubber-tracking.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => {
        if (token !== session) return
        if (data.type === 'ready') { settled = true; clearTimeout(timeout); trackingReady = true; resolve() }
        else if (data.type === 'result') acceptTracking(data)
        else if (data.type === 'error') fail(Error(data.message))
      }
      worker.onerror = event => fail(Error(event.message))
      worker.postMessage({ type: 'init', base })
    } catch (error) { fail(error) }
  })
}
function captureTracking(now: number) {
  if (!trackingReady || trackingBusy || document.hidden || video.currentTime === lastVideo || now - lastTrack < 75) return
  lastVideo = video.currentTime; lastTrack = now; trackingBusy = true
  if (worker) {
    const token = session
    createImageBitmap(video).then(bitmap => {
      if (token !== session || !worker) { bitmap.close(); return }
      worker.postMessage({ type: 'frame', frame: bitmap, time: now }, [bitmap])
    }).catch(error => { trackingBusy = false; console.warn('[고무 인간] 프레임 캡처 오류', error) })
  } else if (tracker) {
    try { acceptTracking(tracker.detect(video, now)) } catch (error) { trackingBusy = false; console.error('[고무 인간] 추적 오류', error) }
  } else trackingBusy = false
}
let running = false, starting = false, raf = 0, lastVideo = -1, lastTrack = 0, lastTime = 0, lastDrawnVideo = -1
let anchor: Point | undefined, offset: Point = { x: 0, y: 0 }, velocity: Point = { x: 0, y: 0 }, held = false
let skin = 'rgb(190,145,125)'
function resize() { lastDrawnVideo = -1; canvas.width = Math.max(1, Math.round(innerWidth)); canvas.height = Math.max(1, Math.round(innerHeight)); frame.width = canvas.width; frame.height = canvas.height }
window.addEventListener('resize', resize); resize()
function path(points: Point[]) { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath() }
function inside(p: Point, polygon: Point[]) { let hit = false; for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) { const a = polygon[i], b = polygon[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) hit = !hit } return hit }
function triangle(a: Point, b: Point, c: Point, A: Point, B: Point, C: Point) {
  const det = a.x * (b.y-c.y) + b.x * (c.y-a.y) + c.x * (a.y-b.y)
  if (Math.abs(det) < .01) return
  const transform = (u: number, v: number, w: number) => [(u*(b.y-c.y)+v*(c.y-a.y)+w*(a.y-b.y))/det, (u*(c.x-b.x)+v*(a.x-c.x)+w*(b.x-a.x))/det, (u*(b.x*c.y-c.x*b.y)+v*(c.x*a.y-a.x*c.y)+w*(a.x*b.y-b.x*a.y))/det]
  const x = transform(A.x,B.x,C.x), y = transform(A.y,B.y,C.y)
  ctx.save(); ctx.beginPath(); ctx.moveTo(A.x,A.y); ctx.lineTo(B.x,B.y); ctx.lineTo(C.x,C.y); ctx.closePath(); ctx.clip(); ctx.setTransform(x[0],y[0],x[1],y[1],x[2],y[2]); ctx.drawImage(frame,0,0); ctx.restore()
}
function render(now: number) {
  if (!running) return
  if (document.hidden) { lastTime = now; raf = requestAnimationFrame(render); return }
  const w = canvas.width, h = canvas.height
  if (video.readyState >= 2) {
    captureTracking(now)
    const moving = held || Math.hypot(offset.x, offset.y) > .1 || Math.hypot(velocity.x, velocity.y) > .1
    if (video.currentTime === lastDrawnVideo && !trackingChanged && !moving) { lastTime = now; raf = requestAnimationFrame(render); return }
    lastDrawnVideo = video.currentTime; trackingChanged = false
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight), vw = video.videoWidth * scale, vh = video.videoHeight * scale, left = (w-vw)/2, top = (h-vh)/2
    source.setTransform(-1,0,0,1,w,0); source.drawImage(video,left,top,vw,vh); source.setTransform(1,0,0,1,0,0)
    const project = (p: Point) => ({ x: w - (left + p.x*vw), y: top + p.y*vh })
    face = rawFace.map(project); hands = rawHands.map(hand => hand.map(project))
    ctx.drawImage(frame,0,0)
    if (face.length > 454) {
      const outline = contour.map(i => face[i]), minX = Math.min(...outline.map(p=>p.x)), maxX = Math.max(...outline.map(p=>p.x)), minY = Math.min(...outline.map(p=>p.y)), maxY = Math.max(...outline.map(p=>p.y)), fw = maxX-minX, fh = maxY-minY
      const pinches = hands.map(hand => ({ point: { x:(hand[4].x+hand[8].x)/2, y:(hand[4].y+hand[8].y)/2 }, distance: Math.hypot(hand[4].x-hand[8].x,hand[4].y-hand[8].y), size: Math.hypot(hand[0].x-hand[9].x,hand[0].y-hand[9].y) }))
      const pinch = pinches.find(p => p.distance < p.size * (held ? .48 : .32) && (held || inside(p.point,outline)))
      if (pinch) { if (!held) { anchor = { x:(pinch.point.x-minX)/fw, y:(pinch.point.y-minY)/fh }; offset = {x:0,y:0}; velocity = {x:0,y:0} } held = true }
      else held = false
      const origin = anchor ? { x:minX+anchor.x*fw, y:minY+anchor.y*fh } : {x:0,y:0}
      const dt = Math.min(.04, (now-(lastTime || now))/1000)
      if (held && pinch) { offset.x += (pinch.point.x-origin.x-offset.x)*.55; offset.y += (pinch.point.y-origin.y-offset.y)*.55; velocity = {x:0,y:0} }
      else { velocity.x += (-100*offset.x-13*velocity.x)*dt; velocity.y += (-100*offset.y-13*velocity.y)*dt; offset.x += velocity.x*dt; offset.y += velocity.y*dt }
      const samples = now - lastSample > 250 ? [face[205],face[425]].map(p => { try { sampleContext.drawImage(frame, Math.max(0,Math.min(w-1,Math.round(p.x))), Math.max(0,Math.min(h-1,Math.round(p.y))), 1, 1, 0, 0, 1, 1); return sampleContext.getImageData(0,0,1,1).data } catch { return null } }).filter(p => p !== null) : []
      if (samples.length) lastSample = now
      if (samples.length) skin = `rgb(${[0,1,2].map(i => Math.round(samples.reduce((sum,p)=>sum+p[i],0)/samples.length)).join(',')})`
      // Cover the original face, then paint the live face texture as a smooth warped mesh.
      ctx.save(); path(outline); ctx.fillStyle = skin; ctx.fill(); ctx.restore()
      const deform = (p: Point) => { const d = Math.hypot((p.x-origin.x)/(fw*.55),(p.y-origin.y)/(fh*.55)); const weight = Math.exp(-d*d*2); return {x:p.x+offset.x*weight,y:p.y+offset.y*weight} }
      const cols = 32, rows = 40
      if (Math.hypot(offset.x, offset.y) > .1) {
      const stretchedOutline = outline.map(deform)
      // Join corresponding contour edges so the stretched skin stays attached
      // even when the displaced silhouette no longer overlaps the original face.
      ctx.save(); ctx.fillStyle = skin
      for (let i = 0; i < outline.length; i++) {
        const next = (i + 1) % outline.length
        path([outline[i], outline[next], stretchedOutline[next], stretchedOutline[i]])
        ctx.fill()
      }
      ctx.restore()
      ctx.save(); path(stretchedOutline); ctx.clip()
      // Paint beneath the warped texture so seams and stretched edges never expose the background.
      ctx.fillStyle = skin; ctx.fillRect(0, 0, w, h)
      const points: Point[] = [], warped: Point[] = []
      for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
        const point = { x: minX + fw*x/cols, y: minY + fh*y/rows }
        points.push(point); warped.push(deform(point))
      }
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = y*(cols+1)+x, j = i+cols+1
        triangle(points[i], points[i+1], points[j], warped[i], warped[i+1], warped[j])
        triangle(points[i+1], points[j+1], points[j], warped[i+1], warped[j+1], warped[j])
      }
      // The blush follows the grabbed texture and fades with the stretch.
      const strength = Math.min(1, Math.hypot(offset.x, offset.y) / (fw * .12))
      if (anchor && strength > .01) {
        const center = deform(origin), radius = Math.max(1, fw * .32)
        const blush = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius)
        blush.addColorStop(0, `rgba(206, 37, 65, ${strength * .82})`)
        blush.addColorStop(.5, `rgba(218, 51, 77, ${strength * .62})`)
        blush.addColorStop(1, 'rgba(218, 51, 77, 0)')
        ctx.fillStyle = blush; ctx.fillRect(center.x-radius, center.y-radius, radius*2, radius*2)
      }
      ctx.restore()
      } else { ctx.save(); path(outline); ctx.clip(); ctx.drawImage(frame, 0, 0); ctx.restore() }
      status.textContent = held ? '잡아당기는 중 · 손가락을 놓으면 돌아와요' : '얼굴 위에서 엄지와 검지를 맞대세요'
    } else { held = false; anchor = undefined; offset = {x:0,y:0}; status.textContent = '얼굴을 카메라에 비춰 주세요' }
  }
  lastTime = now; raf = requestAnimationFrame(render)
}
function stop() { running=false; cancelAnimationFrame(raf); stream?.getTracks().forEach(t=>t.stop()); stream=undefined; video.srcObject=null; session++; trackingReady=false; trackingBusy=false; worker?.terminate(); worker=undefined; tracker?.close(); tracker=undefined; rawFace=[]; rawHands=[]; face=[]; hands=[]; held=false; anchor=undefined; offset={x:0,y:0}; ctx.clearRect(0,0,canvas.width,canvas.height); button.textContent='카메라 시작'; status.textContent='카메라를 켜고 시작해 보세요' }
button.onclick = async () => {
  if (running) { stop(); return } if (starting) return
  starting=true; button.disabled=true; status.textContent='카메라와 얼굴 인식을 준비하고 있어요…'
  try {
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false}); video.srcObject=stream; await video.play()
    const token = ++session; await startTracking(token)
    if (token !== session) return
    running=true; lastVideo=-1; lastDrawnVideo=-1; lastTime=0; button.textContent='카메라 끄기'; raf=requestAnimationFrame(render)
  } catch(error) { console.error('[고무 인간]',error); stop(); status.textContent='카메라 또는 인식을 시작하지 못했어요. 권한과 연결을 확인해 주세요.' }
  finally { starting=false; button.disabled=false }
}
window.addEventListener('pagehide',stop)






