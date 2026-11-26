import './jumadeung.css'
import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { mountJumadeung, saveLastJumadeungScan } from './jumadeung-controller'

document.title='BLINK SCAN'
document.body.className='jumadeung-body'
function Jumadeung(){
 const host=useRef<HTMLElement>(null),video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>mountJumadeung(video.current!,canvas.current!,host.current!),[])
 return <main ref={host} className="jumadeung-page" aria-label="BLINK SCAN 인터랙티브 카메라">
  <video ref={video} autoPlay muted playsInline aria-label="실시간 거울 카메라" />
  <canvas ref={canvas} hidden aria-label="눈을 감은 동안의 슬릿 스캔 기록" />
  <button className="scan-save" type="button" aria-label="완성 사진 PNG 저장" title="PNG 저장 (S)" onClick={saveLastJumadeungScan}>
   <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5" /></svg>
  </button>
 </main>
}
const root=createRoot(document.querySelector<HTMLDivElement>('#app')!)
root.render(<Jumadeung />)
if(import.meta.hot)import.meta.hot.dispose(()=>root.unmount())
