/** Camera-space mask -> mirrored camera-space mask, padded to include hair and moving edges. */
function personMask(confidence: Float32Array, w: number, h: number, radius: number) {
  const mask = new Uint8Array(w*h), horizontal = new Uint8Array(w*h), expanded = new Uint8Array(w*h)
  for (let y=0;y<h;y++) for(let x=0;x<w;x++) mask[y*w+x] = confidence[y*w+w-1-x] > .12 ? 1 : 0
  for (let y=0;y<h;y++) for(let x=0;x<w;x++) {
    for(let k=Math.max(0,x-radius);k<=Math.min(w-1,x+radius);k++) if(mask[y*w+k]) {horizontal[y*w+x]=1;break}
  }
  for (let y=0;y<h;y++) for(let x=0;x<w;x++) {
    for(let k=Math.max(0,y-radius);k<=Math.min(h-1,y+radius);k++) if(horizontal[k*w+x]) {expanded[y*w+x]=1;break}
  }
  return expanded
}

/** Keeps only observed background. Unknown holes are quilted from whole visible texture patches. */
export class KirbyBackground {
  private width=0
  private height=0
  private clean=new Uint8ClampedArray(0)
  private known=new Uint8Array(0)
  private lastMask=new Uint8Array(0)
  private lastOutput=new Uint8ClampedArray(0)
  reset() { this.width=0; this.height=0 }
  update(pixels: Uint8ClampedArray, confidence: Float32Array, w: number, h: number, radius=5, retainMask=false, excluded?: Float32Array) {
    const size=w*h
    if(this.width!==w || this.height!==h) {
      this.width=w;this.height=h;this.clean=new Uint8ClampedArray(size*4);this.known=new Uint8Array(size);this.lastMask=new Uint8Array(size);this.lastOutput=new Uint8ClampedArray(size*4)
    }
    let mask=personMask(confidence,w,h,radius)
    const detected=mask.some(Boolean)
    if(!detected && retainMask) mask=this.lastMask.slice()
    const donorMask=excluded?personMask(excluded,w,h,radius):mask
    // Camera movement invalidates previously observed background; do not paste an old room in a new view.
    let changed=0, checked=0
    for(let i=0;i<size;i+=13) if(!donorMask[i] && this.known[i]) {
      checked++
      if(Math.abs(pixels[i*4]-this.clean[i*4])+Math.abs(pixels[i*4+1]-this.clean[i*4+1])+Math.abs(pixels[i*4+2]-this.clean[i*4+2])>110)changed++
    }
    if(checked>30 && changed/checked>.55) this.known.fill(0)
    for(let i=0;i<size;i++) if(!donorMask[i]) {
      this.clean.set(pixels.subarray(i*4,i*4+4),i*4);this.known[i]=1
    }
    this.lastMask.set(mask)
    const output=new Uint8ClampedArray(size*4)
    // Known background is retained at its actual location, even if a person now occludes it.
    for(let i=0;i<size;i++) if(mask[i] && this.known[i]) {
      output.set(this.clean.subarray(i*4,i*4+3),i*4); output[i*4+3]=255
    }
    const nearest=new Int32Array(size).fill(-1), queue=new Int32Array(size)
    let head=0,tail=0
    for(let i=0;i<size;i++) if(this.known[i]) {nearest[i]=i;queue[tail++]=i}
    while(head<tail) {
      const i=queue[head++],x=i%w,y=Math.floor(i/w)
      for(const n of [x>0?i-1:-1,x+1<w?i+1:-1,y>0?i-w:-1,y+1<h?i+w:-1]) if(n>=0 && nearest[n]<0) {nearest[n]=nearest[i];queue[tail++]=n}
    }
    // Integral validity map: each donor patch must contain background only.
    const sums=new Int32Array((w+1)*(h+1))
    for(let y=0;y<h;y++) {let row=0;for(let x=0;x<w;x++){row+=this.known[y*w+x]?0:1;sums[(y+1)*(w+1)+x+1]=sums[y*(w+1)+x+1]+row}}
    const patch=Math.min(10,w,h), step=Math.max(1,patch-3), donors:number[]=[]
    for(let y=0;y<=h-patch;y+=2)for(let x=0;x<=w-patch;x+=2) {
      const a=y*(w+1)+x,b=(y+patch)*(w+1)+x
      if(sums[b+patch]-sums[b]-sums[a+patch]+sums[a]===0)donors.push(y*w+x)
    }
    const weights=new Float32Array(size), rgb=new Float32Array(size*3)
    for(let ty=0;ty<h;ty+=step)for(let tx=0;tx<w;tx+=step) {
      let needs=false
      for(let y=ty;y<Math.min(h,ty+patch)&&!needs;y++)for(let x=tx;x<Math.min(w,tx+patch);x++)if(mask[y*w+x]&&!this.known[y*w+x]){needs=true;break}
      if(!needs || !donors.length)continue
      const near=nearest[Math.min(h-1,ty+patch/2|0)*w+Math.min(w-1,tx+patch/2|0)]
      let best=donors[0],bestScore=Infinity
      // Bounded donor search preserves patches instead of stretching one boundary pixel.
      for(let c=0;c<Math.min(donors.length,96);c++) {
        const donor=donors[Math.floor(c*donors.length/Math.min(donors.length,96))],dx=donor%w,dy=Math.floor(donor/w)
        let score=Math.abs(dy-ty)*1.6+Math.abs(dx-tx)*.2
        if(near>=0) for(let k=0;k<3;k++) score+=Math.abs(this.clean[(donor+Math.floor(patch/2)*w+Math.floor(patch/2))*4+k]-this.clean[near*4+k])*.3
        for(let y=0;y<patch && ty+y<h;y+=3)for(let x=0;x<patch && tx+x<w;x+=3) {
          const dst=(ty+y)*w+tx+x,src=(dy+y)*w+dx+x
          if(this.known[dst])for(let k=0;k<3;k++)score+=Math.abs(this.clean[dst*4+k]-this.clean[src*4+k])*2
          else if(weights[dst])for(let k=0;k<3;k++)score+=Math.abs(rgb[dst*3+k]/weights[dst]-this.clean[src*4+k])*1.5
        }
        if(score<bestScore){bestScore=score;best=donor}
      }
      for(let y=0;y<patch && ty+y<h;y++)for(let x=0;x<patch && tx+x<w;x++) {
        const dst=(ty+y)*w+tx+x,src=best+y*w+x
        if(!mask[dst]||this.known[dst])continue
        const weight=Math.min(x+1,y+1,patch-x,patch-y,3)
        weights[dst]+=weight
        for(let k=0;k<3;k++)rgb[dst*3+k]+=this.clean[src*4+k]*weight
      }
    }
    for(let i=0;i<size;i++)if(mask[i]&&!this.known[i]) {
      for(let k=0;k<3;k++)output[i*4+k]=weights[i]?rgb[i*3+k]/weights[i]:nearest[i]>=0?this.clean[nearest[i]*4+k]:this.lastOutput[i*4+k]
      output[i*4+3]=255
    }
    this.lastOutput.set(output)
    return output
  }
}

export function extendBackground(pixels: Uint8ClampedArray, confidence: Float32Array, width: number, height: number, radius=5) {
  return new KirbyBackground().update(pixels,confidence,width,height,radius)
}
