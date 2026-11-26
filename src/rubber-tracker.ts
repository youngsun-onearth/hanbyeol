import { FilesetResolver, FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'
import type { ImageSource } from '@mediapipe/tasks-vision'

export class RubberTracker {
  private face?: FaceLandmarker
  private hands?: HandLandmarker
  private closed = false
  async init(base: string) {
    try {
      const files = await FilesetResolver.forVisionTasks(base + 'mediapipe', true)
      const loader = await import(/* @vite-ignore */ files.wasmLoaderPath)
      if (typeof loader.default !== 'function') throw Error('MediaPipe module factory unavailable')
      const runtime = { ...files, wasmLoaderPath: '' }
      const prepare = () => {
        if (this.closed) throw Error('Tracking session closed')
        Object.assign(globalThis, { ModuleFactory: loader.default })
      }
      const canvas = () => {
        const result = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1)
        if (!(result.getContext('webgl2') || result.getContext('webgl'))) throw Error('Tracking WebGL unavailable')
        return result
      }
      prepare()
      this.face = await FaceLandmarker.createFromOptions(runtime, { canvas: canvas(), baseOptions: { modelAssetPath: base + 'mediapipe/face_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1 })
      prepare()
      this.hands = await HandLandmarker.createFromOptions(runtime, { canvas: canvas(), baseOptions: { modelAssetPath: base + 'mediapipe/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 })
      if (this.closed) throw Error('Tracking session closed')
    } catch (error) { this.close(); throw error }
  }
  detect(frame: ImageSource, time: number) {
    if (!this.face || !this.hands || this.closed) throw Error('Tracking session unavailable')
    const face = this.face.detectForVideo(frame, time).faceLandmarks[0] || []
    const hands = this.hands.detectForVideo(frame, time).landmarks
    return { face: face.map(p => ({ x: p.x, y: p.y })), hands: hands.map(hand => hand.map(p => ({ x: p.x, y: p.y }))) }
  }
  close() { this.closed = true; this.face?.close(); this.face = undefined; this.hands?.close(); this.hands = undefined }
}
