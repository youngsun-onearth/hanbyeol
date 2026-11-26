import { JumadeungTracker } from './jumadeung-tracker'
let tracker:JumadeungTracker|undefined
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){tracker=new JumadeungTracker();await tracker.init(data.base);self.postMessage({type:'ready'})}
  else if(data.type==='frame'){
   const frame:ImageBitmap=data.frame
   try{if(!tracker)throw Error('Tracker unavailable');const sample=tracker.detect(frame,data.time,frame.width,frame.height,data.includeHands!==false);self.postMessage({type:'tracking',...sample,time:data.time})}
   finally{frame.close()}
  }
 }catch(error){tracker?.close();tracker=undefined;self.postMessage({type:'error',message:error instanceof Error?error.message:String(error)})}
}
