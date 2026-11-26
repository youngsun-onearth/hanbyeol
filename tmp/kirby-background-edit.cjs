const fs=require('fs'), p='src/kirby.ts'; let s=fs.readFileSync(p,'utf8');
s=s.replace("import * as THREE from 'three'", "import * as THREE from 'three'\nimport { extendBackground } from './kirby-background'")
s=s.replace('swallowed=false, lastMaskTime=0', 'swallowed=false, lastMaskTime=0, lastMaskVideo=-1')
const start=s.indexOf('      // Reconstruct a low-resolution patch'),end=s.indexOf('      fillCtx.putImageData(out,0,0)',start); if(start<0||end<0)throw Error('not found')
s=s.slice(0,start)+`      // Expand the nearest visible background across an opaque, padded person mask.
      fillCanvas.width=mw; fillCanvas.height=mh
      fillCtx.setTransform(-1,0,0,1,mw,0); fillCtx.drawImage(video,0,0,mw,mh); fillCtx.setTransform(1,0,0,1,0,0)
      const frame=fillCtx.getImageData(0,0,mw,mh)
      const out=fillCtx.createImageData(mw,mh)
      out.data.set(extendBackground(frame.data, values, mw, mh))
`+s.slice(end)
s=s.replace('    if(time-lastMaskTime>250) capturePerson(time,false)', '    if(time-lastMaskTime>90 && video.currentTime !== lastMaskVideo) { lastMaskVideo=video.currentTime; capturePerson(time,false) }')
fs.writeFileSync(p,s)
