const fs=require('fs'),file='src/kirby.ts';let s=fs.readFileSync(file,'utf8');
s=s.replace("import { extendBackground } from './kirby-background'", "import { KirbyBackground } from './kirby-background'\nimport { createKirby } from './kirby-model'");
s=s.replace("const fillCtx = fillCanvas.getContext('2d', { willReadFrequently: true })!", "const fillCtx = fillCanvas.getContext('2d', { willReadFrequently: true })!\nconst background = new KirbyBackground()\nconst composite = document.createElement('canvas')\nconst compositeCtx = composite.getContext('2d')!");
let a=s.indexOf('const character = new THREE.Group()'),b=s.indexOf('let width=0',a);if(a<0||b<0)throw Error('model block missing');
s=s.slice(0,a)+`const model = createKirby(), character = model.group; scene.add(character)
`+s.slice(b);
s=s.replace('lastMaskVideo=-1', 'lastMaskVideo=-1, filledAmount=0');
s=s.replace('      if(pixels<40) return', '      if(capture && pixels<40) { status.textContent="사람을 카메라에 비춰 주세요"; return }');
s=s.replace('out.data.set(extendBackground(frame.data, values, mw, mh))', 'out.data.set(background.update(frame.data, values, mw, mh, 5, swallowed))');
s=s.replace('      fillCtx.putImageData(out,0,0)', `      fillCtx.putImageData(out,0,0)
      // Show one complete, synchronised composited frame while invisible: the live video
      // behind a stale mask must never reveal a moving hand or face between detections.
      if(composite.width!==video.videoWidth || composite.height!==video.videoHeight) {composite.width=video.videoWidth;composite.height=video.videoHeight}
      compositeCtx.setTransform(-1,0,0,1,composite.width,0);compositeCtx.drawImage(video,0,0,composite.width,composite.height);compositeCtx.setTransform(1,0,0,1,0,0)
      compositeCtx.drawImage(fillCanvas,0,0,composite.width,composite.height)`);
s=s.replace('  const dt=Math.min', '  if(document.hidden) {nowTime=time;frameId=requestAnimationFrame(render);return}\n  const dt=Math.min');
s=s.replace('  if(!inhaling){ x+=vx*dt; const bound=Math.max(.5,worldWidth/2-1.25);', '  if(!inhaling){ x+=vx*dt*(1-filledAmount*.6); const bound=Math.max(.1,worldWidth/2-1.6);');
s=s.replace('const phase=time*.009, y=-5+hudHeight/pixelScale+1.08+Math.abs(Math.sin(phase))*.06', 'const phase=time*.009, y=-5+hudHeight/pixelScale+1.08+filledAmount*.38+Math.abs(Math.sin(phase))*.06');
a=s.indexOf('  leftFoot.rotation.z=');b=s.indexOf('  backgroundCtx.clearRect',a);if(a<0||b<0)throw Error('animation block');
s=s.slice(0,a)+`  const open=inhaling?Math.min(1,progress*8,(1-progress)*8):0
  const filledTarget=swallowed && progress>.84?1:0
  filledAmount+=(filledTarget-filledAmount)*(1-Math.exp(-dt*10))
  model.update(time,open,filledAmount)
`+s.slice(b);
a=s.indexOf('  if(swallowed) {\n    if(time-lastMaskTime');b=s.indexOf('  personCtx.clearRect',a);if(a<0||b<0)throw Error('render background');
s=s.slice(0,a)+`  if(time-lastMaskTime>(swallowed?100:250) && video.currentTime !== lastMaskVideo && segmenter) { lastMaskVideo=video.currentTime; capturePerson(time,false) }
  if(swallowed && composite.width>0) {
    const cover=cameraCover(); backgroundCtx.drawImage(composite,cover.x,cover.y,cover.w,cover.h)
  }
`+s.slice(b);
s=s.replace("segmenter?.close();renderer.dispose()", "segmenter?.close();background.reset();model.dispose();renderer.dispose()");
fs.writeFileSync(file,s)
