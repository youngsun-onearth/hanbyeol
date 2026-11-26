const fs=require('fs'); const file='src/rubber.ts'; let s=fs.readFileSync(file,'utf8');
s=s.replace('let rawFace: Point[] = [], rawHands: Point[][] = [], lastSample = 0', 'let rawFace: Point[] = [], rawHands: Point[][] = [], lastSample = 0, trackingChanged = false');
s=s.replace('rawHands = result.hands; trackingBusy = false', 'rawHands = result.hands; trackingBusy = false; trackingChanged = true');
s=s.replace('let running = false, starting = false, raf = 0, lastVideo = -1, lastTrack = 0, lastTime = 0', 'let running = false, starting = false, raf = 0, lastVideo = -1, lastTrack = 0, lastTime = 0, lastDrawnVideo = -1');
s=s.replace("function resize() { canvas.width", "function resize() { lastDrawnVideo = -1; canvas.width");
s=s.replace('    const scale = Math.max(w / video.videoWidth', `    captureTracking(now)
    const moving = held || Math.hypot(offset.x, offset.y) > .1 || Math.hypot(velocity.x, velocity.y) > .1
    if (video.currentTime === lastDrawnVideo && !trackingChanged && !moving) { lastTime = now; raf = requestAnimationFrame(render); return }
    lastDrawnVideo = video.currentTime; trackingChanged = false
    const scale = Math.max(w / video.videoWidth`);
s=s.replace('    captureTracking(now)\n    const project', '    const project');
const old=`      ctx.save(); path(outline.map(deform)); ctx.clip()
      for (let y=0;y<rows;y++) for(let x=0;x<cols;x++) { const a={x:minX+fw*x/cols,y:minY+fh*y/rows}, b={x:minX+fw*(x+1)/cols,y:a.y}, c={x:a.x,y:minY+fh*(y+1)/rows}, d={x:b.x,y:c.y}; const A=deform(a), B=deform(b), C=deform(c), D=deform(d); triangle(a,b,c,A,B,C); triangle(b,d,c,B,D,C) }`;
const replacement=`      ctx.save(); path(outline.map(deform)); ctx.clip()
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
      }`;
if(!s.includes(old))throw Error('mesh not found'); s=s.replace(old,replacement);
s=s.replace('rgba(239, 65, 92, ${strength * .4})', 'rgba(220, 32, 51, ${strength * .68})').replace('rgba(239, 75, 100, ${strength * .2})', 'rgba(232, 48, 66, ${strength * .38})').replace("rgba(239, 75, 100, 0)","rgba(232, 48, 66, 0)");
s=s.replace('running=true; lastVideo=-1; lastTime=0;', 'running=true; lastVideo=-1; lastDrawnVideo=-1; lastTime=0;');
fs.writeFileSync(file,s);
