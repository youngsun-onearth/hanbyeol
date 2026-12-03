import type { FaceLandmarker } from '@mediapipe/tasks-vision'

export class HamCamera {
 private stream?:MediaStream
 private detector?:FaceLandmarker
 private generation=0
 constructor(privateVideo:HTMLVideoElement){this.video=privateVideo}
 private video:HTMLVideoElement
 async start(){
  this.stop();const token=this.generation
  if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('카메라는 HTTPS 또는 localhost에서 사용할 수 있어요.')
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
  if(token!==this.generation){stream.getTracks().forEach(t=>t.stop());return false}
  this.stream=stream;this.video.srcObject=stream
  try{
   await this.video.play()
   const {FilesetResolver,FaceLandmarker}=await import('@mediapipe/tasks-vision')
   const base=new URL(import.meta.env.BASE_URL,location.href).href
   const files=await FilesetResolver.forVisionTasks(base+'mediapipe',true)
   const loader=await import(/* @vite-ignore */ files.wasmLoaderPath)
   if(token!==this.generation)return false
   Object.assign(globalThis,{ModuleFactory:loader.default})
   const detector=await FaceLandmarker.createFromOptions({...files,wasmLoaderPath:''},{baseOptions:{modelAssetPath:base+'mediapipe/face_landmarker.task',delegate:'CPU'},runningMode:'IMAGE',numFaces:2,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:false})
   if(token!==this.generation){detector.close();return false}
   this.detector=detector;return true
  }catch(error){if(token===this.generation)this.stop();throw error}
 }
 capture(){
  if(!this.detector||this.video.readyState<2||!this.video.videoWidth||!this.stream?.getVideoTracks().some(t=>t.readyState==='live'))throw Error('카메라가 준비되지 않았어요. 카메라를 다시 켜 주세요.')
  const frame=document.createElement('canvas');frame.width=this.video.videoWidth;frame.height=this.video.videoHeight
  frame.getContext('2d')!.drawImage(this.video,0,0)
  const faces=this.detector.detect(frame).faceLandmarks
  if(faces.length!==1)throw Error(faces.length?'한 사람만 화면에 들어오도록 해 주세요.':'얼굴을 찾지 못했어요. 밝은 곳에서 정면을 바라봐 주세요.')
  const face=faces[0],w=frame.width,h=frame.height
  const left=face[33],right=face[263],chin=face[152],top=face[10]
  const angle=Math.atan2((right.y-left.y)*h,(right.x-left.x)*w)
  if(Math.abs(angle)>.40)throw Error('고개를 조금 더 똑바로 세워 주세요.')
  const faceWidth=Math.hypot((face[454].x-face[234].x)*w,(face[454].y-face[234].y)*h)
  const faceHeight=Math.hypot((chin.x-top.x)*w,(chin.y-top.y)*h)
  if(faceWidth<85||faceHeight<100)throw Error('카메라에 조금 더 가까이 와 주세요.')
  if([10,152,234,454].some(i=>face[i].x<.02||face[i].x>.98||face[i].y<.02||face[i].y>.98))throw Error('얼굴 전체가 화면 안에 들어오도록 해 주세요.')
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512
  const c=canvas.getContext('2d')!
  c.save();c.translate(256,256);c.scale(470/faceWidth,480/faceHeight);c.rotate(-angle)
  c.drawImage(frame,-(left.x+right.x)*w/2,-(top.y+chin.y)*h/2);c.restore()
  // Warm, softly feathered oval keeps hair/background out and blends into cream cheeks.
  c.fillStyle='rgba(255,228,200,.10)';c.fillRect(0,0,512,512)
  c.globalCompositeOperation='destination-in';c.save();c.translate(256,256);c.scale(.84,1)
  const mask=c.createRadialGradient(0,0,175,0,0,250);mask.addColorStop(0,'#fff');mask.addColorStop(.65,'#ffffffdb');mask.addColorStop(1,'#ffffff00')
  c.fillStyle=mask;c.fillRect(-310,-256,620,512);c.restore();c.globalCompositeOperation='source-over'
  return canvas
 }
 stop(){this.generation++;this.stream?.getTracks().forEach(t=>t.stop());this.stream=undefined;this.video.pause();this.video.srcObject=null;this.detector?.close();this.detector=undefined}
}
