import {FilesetResolver,FaceLandmarker,GestureRecognizer,PoseLandmarker} from '@mediapipe/tasks-vision'
import type {ImageSource} from '@mediapipe/tasks-vision'
import {FACE_KEYS} from './boxing-protocol'
import type {BoxingPacket} from './boxing-protocol'
export class BoxingTracker{
 private face?:FaceLandmarker
 private hands?:GestureRecognizer
 private pose?:PoseLandmarker
 private closed=false
 private poseData=new Float32Array(0)
 private poseTime=-Infinity
 private faceData=new Float32Array(0)
 private faceTime=-Infinity
 async init(base:string,progress?:(stage:string)=>void){
  try{
   const files=await FilesetResolver.forVisionTasks(base+'mediapipe',true),loader=await import(/* @vite-ignore */ files.wasmLoaderPath)
   const prepare=()=>{
    if(this.closed)throw Error('Closed boxing tracking session')
    if(typeof loader.default!=='function')throw Error('MediaPipe module factory unavailable')
    Object.assign(globalThis,{ModuleFactory:loader.default})
    const canvas=typeof document!=='undefined'?document.createElement('canvas'):typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(1,1):undefined
    if(!canvas||!(canvas.getContext('webgl2')||canvas.getContext('webgl')))throw Error('Tracking WebGL unavailable')
    return canvas
   }
   const runtime={...files,wasmLoaderPath:''}
   progress?.('얼굴 인식 준비 중…')
   this.face=await FaceLandmarker.createFromOptions(runtime,{canvas:prepare(),baseOptions:{modelAssetPath:base+'mediapipe/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.55,minFacePresenceConfidence:.55,minTrackingConfidence:.55,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:false})
   progress?.('양손 인식 준비 중…')
   this.hands=await GestureRecognizer.createFromOptions(runtime,{canvas:prepare(),baseOptions:{modelAssetPath:base+'mediapipe/gesture_recognizer.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.42,minHandPresenceConfidence:.42,minTrackingConfidence:.45,cannedGesturesClassifierOptions:{maxResults:1}})
   progress?.('상체 인식 준비 중…')
   this.pose=await PoseLandmarker.createFromOptions(runtime,{canvas:prepare(),baseOptions:{modelAssetPath:base+'mediapipe/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.55,minPosePresenceConfidence:.55,minTrackingConfidence:.55,outputSegmentationMasks:false})
   if(this.closed)throw Error('Closed boxing tracking session')
  }catch(error){this.close();throw error}
 }
 detect(frame:ImageSource,time:number):BoxingPacket
 detect(frame:ImageSource,time:number,publish:(packet:BoxingPacket)=>void):void
 detect(frame:ImageSource,time:number,publish?:(packet:BoxingPacket)=>void):BoxingPacket|void{
  if(this.closed||!this.face||!this.hands||!this.pose)throw Error('Boxing tracker not ready')
  // Hands get every frame. Stagger the auxiliary tasks so three models never block one sample.
  const handResult=this.hands.recognizeForVideo(frame,time)
  const hands=new Float32Array(handResult.landmarks.length*63),world=new Float32Array(handResult.worldLandmarks.length*63)
  handResult.landmarks.forEach((hand,h)=>hand.forEach((p,i)=>{const j=h*63+i*3;hands[j]=p.x;hands[j+1]=p.y;hands[j+2]=p.z}))
  handResult.worldLandmarks.forEach((hand,h)=>hand.forEach((p,i)=>{const j=h*63+i*3;world[j]=p.x;world[j+1]=p.y;world[j+2]=p.z}))
  const snapshot=():BoxingPacket=>({type:'tracking',time,faceTime:this.faceTime,face:this.faceData.slice(),hands,world,labels:handResult.handedness.map(h=>h[0]?.categoryName||''),scores:handResult.handedness.map(h=>h[0]?.score??0),gestures:handResult.gestures.map(h=>h[0]?.categoryName||''),gestureScores:handResult.gestures.map(h=>h[0]?.score??0),pose:this.poseData.slice(),poseTime:this.poseTime})
  // Publish hands before auxiliary inference; keep only one camera frame in flight.
  publish?.(snapshot())
  const faceDue=time-this.faceTime>=95,poseDue=time-this.poseTime>=220
  if(faceDue&&(!poseDue||this.faceTime<=this.poseTime)){
   const landmarks=this.face.detectForVideo(frame,time).faceLandmarks[0]
   this.faceData=new Float32Array(landmarks?FACE_KEYS.length*3:0)
   if(landmarks)FACE_KEYS.forEach((index,i)=>{const p=landmarks[index];this.faceData[i*3]=p.x;this.faceData[i*3+1]=p.y;this.faceData[i*3+2]=p.z})
   this.faceTime=time
  }else if(poseDue){
   const result=this.pose.detectForVideo(frame,time),pose=result.landmarks[0]
   this.poseData=new Float32Array(pose?pose.length*4:0)
   pose?.forEach((p,i)=>this.poseData.set([p.x,p.y,p.z,p.visibility??0],i*4))
   this.poseTime=time;result.close()
  }
  if(!publish)return snapshot()
 }
 close(){this.closed=true;this.face?.close();this.hands?.close();this.pose?.close();this.face=undefined;this.hands=undefined;this.pose=undefined;this.poseData=this.faceData=new Float32Array(0)}
}
