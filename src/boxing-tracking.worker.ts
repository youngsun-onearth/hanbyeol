import {BoxingTracker} from './boxing-tracker'
let tracker:BoxingTracker|undefined
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){
   tracker=new BoxingTracker()
   await tracker.init(data.base,stage=>self.postMessage({type:'progress',stage}))
   self.postMessage({type:'ready'})
  }else if(data.type==='frame'){
   const frame:ImageBitmap=data.frame
   try{
    if(!tracker)throw Error('Boxing tracker unavailable')
    tracker.detect(frame,data.time,result=>{
     const transfer:Transferable[]=[result.face.buffer,result.hands.buffer,result.pose.buffer]
     if(result.world)transfer.push(result.world.buffer)
     self.postMessage(result,{transfer})
    })
    self.postMessage({type:'frame-done'})
   }finally{frame.close()}
  }
 }catch(error){tracker?.close();tracker=undefined;self.postMessage({type:'error',message:error instanceof Error?error.message:String(error)})}
}
