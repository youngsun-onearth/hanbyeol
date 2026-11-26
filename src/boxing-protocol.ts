import type {Point3,BoxingHand} from './boxing-engine'
export const FACE_KEYS=[1,10,152,234,454,205,425,33,263]
export type BoxingPacket={type:'tracking';time:number;faceTime?:number;face:Float32Array;hands:Float32Array;world?:Float32Array;labels:string[];scores:number[];gestures?:string[];gestureScores?:number[];pose:Float32Array;poseTime:number}
export function decodeBoxing(packet:BoxingPacket){
 const face:Point3[]=[],hands:BoxingHand[]=[],pose:Point3[]=[]
 for(let i=0;i<packet.face.length/3;i++)face[FACE_KEYS[i]]={x:packet.face[i*3],y:packet.face[i*3+1],z:packet.face[i*3+2]}
 for(let h=0;h<Math.min(2,Math.floor(packet.hands.length/63));h++){
  const points:Point3[]=[],world:Point3[]=[]
  for(let i=0;i<21;i++){
   const j=(h*21+i)*3;points.push({x:packet.hands[j],y:packet.hands[j+1],z:packet.hands[j+2]})
   if(packet.world&&packet.world.length>=j+3)world.push({x:packet.world[j],y:packet.world[j+1],z:packet.world[j+2]})
  }
  hands.push({points,world:world.length===21?world:undefined,label:packet.labels[h]??'',score:packet.scores[h]??0,gesture:packet.gestures?.[h],gestureScore:packet.gestureScores?.[h]})
 }
 for(let i=0;i<packet.pose.length;i+=4)pose.push({x:packet.pose[i],y:packet.pose[i+1],z:packet.pose[i+2],visibility:packet.pose[i+3]})
 return {face,hands,pose}
}
