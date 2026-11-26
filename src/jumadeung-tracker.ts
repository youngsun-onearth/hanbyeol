import { FilesetResolver, FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'
import type { ImageSource } from '@mediapipe/tasks-vision'
import { measureEyes } from './jumadeung-eyes'
import type { EyeSample } from './jumadeung-eyes'
import type { TrackedHands } from './jumadeung-hands'
export type TrackingSample={eyes:EyeSample;hands:TrackedHands;handsTime:number}
export class JumadeungTracker {
 private face:FaceLandmarker|undefined
 private hands:HandLandmarker|undefined
 private lastHands:TrackedHands=[]
 private handsTime=-Infinity
 private closed=false
 async init(base:string){
  try{
   const files=await FilesetResolver.forVisionTasks(base+'mediapipe',true),loader=await import(/* @vite-ignore */ files.wasmLoaderPath)
   if(this.closed)throw Error('Closed tracking session')
   Object.assign(globalThis,{ModuleFactory:loader.default})
   const canvas=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(1,1)
   this.face=await FaceLandmarker.createFromOptions({...files,wasmLoaderPath:''},{canvas,baseOptions:{modelAssetPath:base+'mediapipe/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.5,minFacePresenceConfidence:.5,minTrackingConfidence:.5,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:false})
   if(this.closed)throw Error('Closed tracking session')
   Object.assign(globalThis,{ModuleFactory:loader.default})
   const handCanvas=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(1,1)
   this.hands=await HandLandmarker.createFromOptions({...files,wasmLoaderPath:''},{canvas:handCanvas,baseOptions:{modelAssetPath:base+'mediapipe/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.5})
   if(this.closed)throw Error('Closed tracking session')
  }catch(error){this.close();throw error}
 }
 detect(frame:ImageSource,time:number,width:number,height:number,includeHands=true):TrackingSample{
  if(!this.face||this.closed)throw Error('Face tracker unavailable')
  const points=this.face.detectForVideo(frame,time).faceLandmarks[0]
  if(includeHands&&this.hands&&time-this.handsTime>=83){
   this.lastHands=this.hands.detectForVideo(frame,time).landmarks.map(hand=>hand.map(p=>({x:p.x,y:p.y,z:p.z})))
   this.handsTime=time
  }
  return {eyes:points?measureEyes(points,width,height):undefined,hands:includeHands?this.lastHands:[],handsTime:includeHands?this.handsTime:time}
 }
 close(){this.closed=true;this.face?.close();this.face=undefined;this.hands?.close();this.hands=undefined;this.lastHands=[]}
}
