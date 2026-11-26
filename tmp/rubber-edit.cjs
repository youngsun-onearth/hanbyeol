const fs = require('fs'); const file='src/rubber.ts'; let s=fs.readFileSync(file,'utf8');
s=s.replace("import { FilesetResolver, FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'", "import { RubberTracker } from './rubber-tracker'");
s=s.replace('let faceTracker: FaceLandmarker | undefined, handTracker: HandLandmarker | undefined', `let tracker: RubberTracker | undefined, worker: Worker | undefined
let trackingReady = false, trackingBusy = false, session = 0
let rawFace: Point[] = [], rawHands: Point[][] = [], lastSample = 0
function acceptTracking(result: { face: Point[]; hands: Point[][] }) { rawFace = result.face; rawHands = result.hands; trackingBusy = false }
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
}`);
let start=s.indexOf('    if (video.currentTime !== lastVideo'),end=s.indexOf('    ctx.drawImage(frame,0,0)',start); if(start<0||end<0) throw Error('block not found');
s=s.slice(0,start)+`    captureTracking(now)
    const project = (p: Point) => ({ x: w - (left + p.x*vw), y: top + p.y*vh })
    face = rawFace.map(project); hands = rawHands.map(hand => hand.map(project))
`+s.slice(end);
s=s.replace('      const samples = [face[205],face[425]]', '      const samples = now - lastSample > 250 ? [face[205],face[425]]').replace('.filter(p => p !== null)\n      if (samples.length)', '.filter(p => p !== null) : []\n      if (samples.length) lastSample = now\n      if (samples.length)');
s=s.replace('      ctx.save(); path(outline.map(deform)); ctx.clip()\n      for (let y=0;', '      if (Math.hypot(offset.x, offset.y) > .1) {\n      ctx.save(); path(outline.map(deform)); ctx.clip()\n      for (let y=0;').replace('      ctx.restore()\n      status.textContent', '      ctx.restore()\n      } else { ctx.save(); path(outline); ctx.clip(); ctx.drawImage(frame, 0, 0); ctx.restore() }\n      status.textContent');
s=s.replace('faceTracker?.close(); handTracker?.close(); faceTracker=undefined; handTracker=undefined;', 'session++; trackingReady=false; trackingBusy=false; worker?.terminate(); worker=undefined; tracker?.close(); tracker=undefined; rawFace=[]; rawHands=[];');
start=s.indexOf('    const base=import.meta.env.BASE_URL, files='); end=s.indexOf('    running=true;',start); if(start<0||end<0) throw Error('init block not found'); s=s.slice(0,start)+`    const token = ++session; await startTracking(token)
    if (token !== session) return
`+s.slice(end);
s=s.replace('function render(now: number) {\n  if (!running) return', 'function render(now: number) {\n  if (!running) return\n  if (document.hidden) { lastTime = now; raf = requestAnimationFrame(render); return }');
fs.writeFileSync(file,s);
