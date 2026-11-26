import { build } from 'vite'
import { readFile, writeFile, readdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
await build({ configFile: false, logLevel: 'warn', build: { lib: { entry: resolve('src/bath.ts'), name: 'BathPreview', formats: ['iife'], fileName: 'bath-preview' }, outDir: 'tmp/bath-preview', emptyOutDir: false, minify: true } })
const dir = 'tmp/bath-preview'
const files = await readdir(dir)
const js = await readFile(`${dir}/${files.find(f => f.endsWith('.js'))}`, 'utf8')
const css = await readFile(`${dir}/${files.find(f => f.endsWith('.css'))}`, 'utf8')
const avatar = { skin: '#f6cfb2', towel: '#f58da5', accent: '#fff8ed', hair: '#392822', pattern: 1 }
const players = [
  { id: 'qa', nickname: '한별', x: 0, z: 3.7, zone: null, slot: 0 },
  { id: 'pool', nickname: '보글보글', x: -5.9, z: -3.1, zone: 'outdoor', slot: 0 },
  { id: 'sauna', nickname: '포근', x: 4.5, z: -3.6, zone: 'sauna', slot: 1 },
  { id: 'shower', nickname: '뽀송', x: 4.75, z: 3.6, zone: 'shower', slot: 1 },
  { id: 'scrub', nickname: '개운', x: -5.6, z: 3.3, zone: 'scrub', slot: 0 },
  { id: 'fountain', nickname: '첨벙', x: 1.1, z: .3, zone: 'fountain', slot: 1 },
].map((p, i) => ({ ...p, foam: p.zone === 'shower' ? 1 : 0, heat: p.zone === 'sauna' ? .85 : 0, cooling: p.zone === 'sauna' ? 1.6 : 0, flipped: false, angle: 0, walking: p.zone === 'outdoor', avatar: { ...avatar, towel: ['#f58da5', '#7ccecb', '#a69ee6', '#ffca65', '#80b4e9', '#89c8b4'][i] } }))
const prelude = `let qaFrames=0;const qaRAF=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>qaFrames++<14?qaRAF(cb):0;window.onerror=(m,s,l)=>{const e=document.createElement('pre');e.textContent=m+' '+l;e.style='position:fixed;top:0;z-index:99999;color:red;background:white';document.body.append(e)};class QAWebSocket extends EventTarget{static OPEN=1;readyState=1;constructor(){super();setTimeout(()=>this.dispatchEvent(new Event('open')),0)}send(raw){if(JSON.parse(raw).type==='join')this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({type:'welcome',id:'qa',players:${JSON.stringify(players)}})}))}close(){}}window.WebSocket=QAWebSocket;`
await writeFile(`${dir}/index.html`, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="app"></div><script>${prelude}</script><script>${js}</script><script>document.querySelector('#bath-name').value='한별';document.querySelector('#bath-join').requestSubmit();</script>`)
// Profiles contain locked Cookies/Network/Sessions files; never put them in Vite's root.
const profilePath = await mkdtemp(resolve(tmpdir(), 'bath-qa-profile-'))
await writeFile(`${dir}/browser-profile-path.txt`, profilePath)
console.log(`Browser profile (outside the project): ${profilePath}`)
