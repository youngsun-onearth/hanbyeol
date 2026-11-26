export type Selection = { values: Float32Array; width: number; height: number; cx: number; cy: number; bounds: {x:number;y:number;width:number;height:number} }
/** Pick only the connected foreground under the reticle, never every person in the frame. */
export function selectAt(values: Float32Array, width:number, height:number, x:number, y:number, radius=2): Selection | undefined {
  if(x<0||x>1||y<0||y>1)return
  const sx=Math.min(width-1,Math.floor(x*width)),sy=Math.min(height-1,Math.floor(y*height))
  let seed=-1,best=Infinity
  for(let yy=Math.max(0,sy-radius);yy<=Math.min(height-1,sy+radius);yy++)for(let xx=Math.max(0,sx-radius);xx<=Math.min(width-1,sx+radius);xx++) {
    const d=(xx-sx)**2+(yy-sy)**2
    if(d<=radius*radius&&values[yy*width+xx]>.5&&d<best){best=d;seed=yy*width+xx}
  }
  if(seed<0)return
  const selected=new Float32Array(width*height),queue=new Int32Array(width*height)
  let head=0,tail=1,minX=width,maxX=0,minY=height,maxY=0,sumX=0,sumY=0
  queue[0]=seed;selected[seed]=1
  while(head<tail) {
    const i=queue[head++],xx=i%width,yy=Math.floor(i/width)
    minX=Math.min(minX,xx);maxX=Math.max(maxX,xx);minY=Math.min(minY,yy);maxY=Math.max(maxY,yy);sumX+=xx;sumY+=yy
    for(const n of [xx?i-1:-1,xx+1<width?i+1:-1,yy?i-width:-1,yy+1<height?i+width:-1])if(n>=0&&!selected[n]&&values[n]>.35){selected[n]=1;queue[tail++]=n}
  }
  const edges=Number(minX===0)+Number(minY===0)+Number(maxX===width-1)+Number(maxY===height-1)
  if(tail<6 || tail>width*height*.85 || edges>=3)return
  return {values:selected,width,height,cx:(sumX/tail+.5)/width,cy:(sumY/tail+.5)/height,bounds:{x:minX/width,y:minY/height,width:(maxX-minX+1)/width,height:(maxY-minY+1)/height}}
}

export function screenToCamera(x:number,y:number,screenWidth:number,screenHeight:number,videoWidth:number,videoHeight:number) {
  const scale=Math.max(screenWidth/videoWidth,screenHeight/videoHeight)
  return {x:1-(x-(screenWidth-videoWidth*scale)/2)/(videoWidth*scale),y:(y-(screenHeight-videoHeight*scale)/2)/(videoHeight*scale)}
}

export function overlaps(a:Selection,b:Selection) {
  let overlap=0,total=0
  for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)if(b.values[y*b.width+x]) {
    total++;if(a.values[Math.min(a.height-1,Math.floor(y*a.height/b.height))*a.width+Math.min(a.width-1,Math.floor(x*a.width/b.width))])overlap++
  }
  return total>0&&overlap/total>.2
}

