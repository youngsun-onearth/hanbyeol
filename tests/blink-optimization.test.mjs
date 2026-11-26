import {test} from 'node:test'
import assert from 'node:assert/strict'
import {HalftoneTrail} from '../src/jumadeung-halftone.ts'
import {grayscaleBytes} from '../src/camera-compat.ts'

// Minimal canvas memory adapter: checks the raster cache against a full recomputation,
// without launching a browser or claiming to validate browser compositing/GPU behavior.
class Canvas {
 w=1;h=1;data=new Uint8ClampedArray(4);puts=0
 get width(){return this.w}set width(value){this.w=value;this.data=new Uint8ClampedArray(this.w*this.h*4)}
 get height(){return this.h}set height(value){this.h=value;this.data=new Uint8ClampedArray(this.w*this.h*4)}
 getContext(){
  const c=this
  return {
   save(){},restore(){},
   createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
   clearRect(){c.data.fill(0)},
   getImageData(){return {data:c.data.slice(),width:c.w,height:c.h}},
   putImageData(image,dx,dy,left=0,top=0,width=image.width,height=image.height){
    c.puts++
    for(let y=top;y<top+height;y++)for(let x=left;x<left+width;x++){
     const from=(y*image.width+x)*4,to=((y+dy)*c.w+x+dx)*4
     c.data.set(image.data.subarray(from,from+4),to)
    }
   },
   drawImage(source,dx,dy,width=source.width,height=source.height){
    // Only source sampling affects the bitmap under test. Alpha compositing is deferred to QA.
    for(let y=Math.max(0,Math.ceil(dy));y<Math.min(c.h,dy+height);y++)for(let x=Math.max(0,Math.ceil(dx));x<Math.min(c.w,dx+width);x++){
     const sx=Math.min(source.w-1,Math.floor((x-dx)/width*source.w)),sy=Math.min(source.h-1,Math.floor((y-dy)/height*source.h))
     const from=(sy*source.w+sx)*4,to=(y*c.w+x)*4
     c.data.set(source.data.subarray(from,from+4),to)
    }
   },
  }
 }
}

test('cached bitmap pixels equal full recomputation through motion, source changes, hand loss and scroll',()=>{
 const before=globalThis.document
 globalThis.document={createElement:()=>new Canvas()}
 try{
  const source=new Canvas();source.width=168;source.height=84
  for(let y=0;y<84;y++)for(let x=0;x<168;x++){
   const i=(y*168+x)*4;source.data[i]=source.data[i+1]=source.data[i+2]=(x*13+y*7)%256;source.data[i+3]=255
  }
  const cached=new HalftoneTrail(),full=new HalftoneTrail()
  cached.resize(168,84,1);full.resize(168,84,1)
  for(let frame=0;frame<18;frame++){
   const time=frame*100,left=frame*5%150
   for(let y=0;y<84;y++)for(let x=left;x<left+5;x++){
    const i=(y*168+x)*4;source.data[i]=source.data[i+1]=source.data[i+2]=(frame*37+y*11)%256
   }
   const hands=frame<8?[Array.from({length:21},()=>({x:.3+frame*.025,y:.5}))]:[]
   for(const trail of [cached,full]){
    if(frame===10)trail.scroll(5)
    trail.invalidateSource(left,5);trail.track(hands,time,time,168,84)
   }
   full.cachedSpacing.fill(NaN)
   cached.render(source,time,true);full.render(source,time,true)
   assert.deepEqual(cached.bitmapImage.data,full.bitmapImage.data,`frame ${frame}`)
   assert.deepEqual(cached.maskImage.data,full.maskImage.data,`mask ${frame}`)
  }
  const writes=cached.bitmap.puts
  cached.render(source,2000,true)
  assert.equal(cached.bitmap.puts,writes,'unchanged raster avoids uploading the bitmap again')
 }finally{if(before===undefined)delete globalThis.document;else globalThis.document=before}
})

test('grayscale fallback preserves alpha and matches the camera luminance coefficients',()=>{
 const pixels=new Uint8ClampedArray([255,0,0,255,0,255,0,100,0,0,255,0,128,128,128,255])
 grayscaleBytes(pixels)
 assert.deepEqual([...pixels],[54,54,54,255,182,182,182,100,18,18,18,0,128,128,128,255])
})
