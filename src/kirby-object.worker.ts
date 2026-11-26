import { FilesetResolver, InteractiveSegmenterLegacy } from '@mediapipe/tasks-vision'
import { selectAt } from './kirby-target'
let tracker: InteractiveSegmenterLegacy | undefined
self.onmessage=async ({data})=>{
  try {
    if(data.type==='init') {
      const files=await FilesetResolver.forVisionTasks(data.base+'mediapipe',true)
      const loader=await import(/* @vite-ignore */ files.wasmLoaderPath)
      Object.assign(globalThis,{ModuleFactory:loader.default})
      tracker=await InteractiveSegmenterLegacy.createFromOptions({...files,wasmLoaderPath:''},{canvas:new OffscreenCanvas(1,1),baseOptions:{modelAssetPath:data.base+'mediapipe/magic_touch.tflite',delegate:'CPU'},outputConfidenceMasks:true,outputCategoryMask:false})
      self.postMessage({type:'ready'})
    } else if(data.type==='select') {
      const frame:ImageBitmap=data.frame
      try {
        if(!tracker)throw Error('Object model not ready')
        tracker.segment(frame,{keypoint:{x:data.x,y:data.y}},result=>{
          const masks=result.confidenceMasks || []
          const chosen=masks.reduce<typeof masks[number]|undefined>((best,mask)=>{
            const at=(m:typeof mask)=>m.getAsFloat32Array()[Math.min(m.height-1,Math.floor(data.y*m.height))*m.width+Math.min(m.width-1,Math.floor(data.x*m.width))]
            return !best||at(mask)>at(best)?mask:best
          },undefined)
          const selection=chosen?selectAt(chosen.getAsFloat32Array(),chosen.width,chosen.height,data.x,data.y):undefined
          if(selection)(self as unknown as {postMessage(message:unknown,transfer:Transferable[]):void}).postMessage({type:'selection',id:data.id,selection},[selection.values.buffer as ArrayBuffer])
          else self.postMessage({type:'selection',id:data.id})
        })
      } finally {frame.close()}
    }
  } catch(error){self.postMessage({type:'error',id:data.id,message:error instanceof Error?error.message:String(error)})}
}

