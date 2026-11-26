let filterSupport:boolean|undefined
/** Probe pixels once: property detection alone misses partially implemented WebViews. */
export function hasCanvasGrayscale(){
 if(filterSupport!==undefined)return filterSupport
 const source=document.createElement('canvas'),target=document.createElement('canvas')
 source.width=source.height=target.width=target.height=1
 const a=source.getContext('2d')!,b=target.getContext('2d',{willReadFrequently:true})!
 try{
  if(!('filter' in b))return filterSupport=false
  a.fillStyle='#ff0000';a.fillRect(0,0,1,1);b.filter='grayscale(1)';b.drawImage(source,0,0)
  const p=b.getImageData(0,0,1,1).data
  return filterSupport=p[0]>0&&p[0]===p[1]&&p[1]===p[2]
 }catch{return filterSupport=false}
}
export function grayscaleBytes(bytes:Uint8ClampedArray){
 for(let i=0;i<bytes.length;i+=4){const gray=Math.round(bytes[i]*.2126+bytes[i+1]*.7152+bytes[i+2]*.0722);bytes[i]=bytes[i+1]=bytes[i+2]=gray}
}
/** Used only on browsers without Canvas filters, and only for the newly written strip. */
export function grayscaleRegion(ctx:CanvasRenderingContext2D,x:number,y:number,width:number,height:number){
 const image=ctx.getImageData(x,y,width,height);grayscaleBytes(image.data);ctx.putImageData(image,x,y)
}
