const fs=require('fs');let s=fs.readFileSync('src/kirby.ts','utf8');
s=s.replace('<canvas class="kirby-person"></canvas>', '<canvas class="kirby-background"></canvas><canvas class="kirby-person"></canvas>');
s=s.replace('<div class="kirby-prompt"><strong>✦ INHALE!</strong><span>화면을 터치해 흡입!</span></div><div class="kirby-lives"><strong>★ &nbsp; ADVENTURE</strong><div>◕ &nbsp; × &nbsp; 03</div></div>', '<div class="kirby-lives"><strong>ENEMY <span class="enemy-meter"><i></i></span></strong><div>◕ × &nbsp; 03</div></div>');
s=s.replace('<output class="kirby-status"', '<button class="kirby-restore" type="button" hidden>다시 나타나기</button><output class="kirby-status"');
s=s.replace("const personCanvas =", "const restore = document.querySelector<HTMLButtonElement>('.kirby-restore')!\nconst backgroundCanvas = document.querySelector<HTMLCanvasElement>('.kirby-background')!\nconst backgroundCtx = backgroundCanvas.getContext('2d')!\nconst fillCanvas = document.createElement('canvas')\nconst fillCtx = fillCanvas.getContext('2d', { willReadFrequently: true })!\nconst personCanvas =");
s=s.replace('let x=0, vx=.8, actionStart=-Infinity, target={x:0,y:0}, cutoutReady=false, captureBusy=false', 'let x=0, vx=.8, actionStart=-Infinity, target={x:0,y:0}, cutoutReady=false, captureBusy=false, swallowed=false, lastMaskTime=0');
s=s.replace('renderer.setSize(width,height); personCanvas.width', 'renderer.setSize(width,height); backgroundCanvas.width=Math.round(width*dpr); backgroundCanvas.height=Math.round(height*dpr); backgroundCtx.setTransform(dpr,0,0,dpr,0,0); personCanvas.width');
s=s.replace('function capturePerson(time:number) {', 'function capturePerson(time:number, capture = true) {');
s=s.replace('  captureBusy=true; cutoutReady=false', '  captureBusy=true; if (capture) cutoutReady=false; lastMaskTime=time');
let start=s.indexOf('      const img=maskCtx.createImageData');let end=s.indexOf('      cutoutReady=true',start);if(start<0||end<0)throw Error('no segment section');
s=s.slice(0,start)+`      const img=maskCtx.createImageData(mw,mh); let pixels=0
      for(let i=0;i<values.length;i++) { const alpha=Math.max(0,Math.min(255,Math.round((values[i]-.25)*850))); img.data[i*4]=255; img.data[i*4+1]=255; img.data[i*4+2]=255; img.data[i*4+3]=alpha; if(alpha>128)pixels++ }
      if(pixels<40){ fillCanvas.width=1; fillCanvas.height=1; return }
      maskCtx.putImageData(img,0,0)
      if (capture) {
        cutout.width=video.videoWidth; cutout.height=video.videoHeight
        cutCtx.setTransform(-1,0,0,1,cutout.width,0); cutCtx.drawImage(video,0,0,cutout.width,cutout.height); cutCtx.globalCompositeOperation='destination-in'; cutCtx.drawImage(maskCanvas,0,0,cutout.width,cutout.height); cutCtx.globalCompositeOperation='source-over'; cutCtx.setTransform(1,0,0,1,0,0)
        swallowed=true; restore.hidden=false; cutoutReady=true
      }
      // Reconstruct a low-resolution patch from pixels outside each mask row.
      // The camera cannot see the true hidden background, so interpolate the visible sides.
      fillCanvas.width=mw; fillCanvas.height=mh
      fillCtx.setTransform(-1,0,0,1,mw,0); fillCtx.drawImage(video,0,0,mw,mh); fillCtx.setTransform(1,0,0,1,0,0)
      const frame=fillCtx.getImageData(0,0,mw,mh), out=fillCtx.createImageData(mw,mh)
      for(let row=0;row<mh;row++) {
        for(let col=0;col<mw;col++) {
          const sourceCol=mw-1-col, alpha=img.data[(row*mw+sourceCol)*4+3]
          if (!alpha) continue
          let l=col-1,r=col+1
          while(l>=0 && img.data[(row*mw+(mw-1-l))*4+3]>15) l--
          while(r<mw && img.data[(row*mw+(mw-1-r))*4+3]>15) r++
          const left=l>=0?l:Math.min(mw-1,r), right=r<mw?r:Math.max(0,l)
          const weight=left===right?0:(col-left)/(right-left), dst=(row*mw+col)*4
          for(let c=0;c<3;c++) out.data[dst+c]=frame.data[(row*mw+left)*4+c]*(1-weight)+frame.data[(row*mw+right)*4+c]*weight
          out.data[dst+3]=alpha
        }
      }
      fillCtx.putImageData(out,0,0)
`+s.slice(end+'      cutoutReady=true'.length);
s=s.replace('  personCtx.clearRect(0,0,width,height)', `  backgroundCtx.clearRect(0,0,width,height)
  if(swallowed) {
    if(time-lastMaskTime>250) capturePerson(time,false)
    const cover=cameraCover(); backgroundCtx.drawImage(fillCanvas,cover.x,cover.y,cover.w,cover.h)
  }
  personCtx.clearRect(0,0,width,height)`);
s=s.replace("stage.addEventListener('pointerdown',inhale)", "stage.addEventListener('pointerdown',inhale)\nrestore.onclick=()=>{swallowed=false; cutoutReady=false; restore.hidden=true; backgroundCtx.clearRect(0,0,width,height); status.textContent='화면을 눌러 사람을 흡입해 보세요'}");
s=s.replace("  if(!active || (event.target as Element).closest('button, nav, .kirby-hud'))return", "  if(!active || swallowed || (event.target as Element).closest('button, nav, .kirby-hud'))return");
s=s.replace('color:0xffa9ca','color:0xffa7ca').replace('-.95,.05,.02,.4,.3,.33','-.92,.20,.02,.38,.34,.33').replace('.95,.05,.02,.4,.3,.33','.92,.20,.02,.38,.34,.33').replace('for (const x of [-.31,.31])','for (const x of [-.27,.27])').replace('x,.37,.768,.13,.35,.06','x,.39,.77,.125,.34,.06').replace('x*1.9,.02,.68,.19,.095,.025','x*2.15,.03,.68,.18,.085,.025');
fs.writeFileSync('src/kirby.ts',s);

