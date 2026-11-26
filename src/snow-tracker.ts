import { FilesetResolver, HandLandmarker, FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision'
import type { ImageSource } from '@mediapipe/tasks-vision'
import type { SnowColliderSnapshot } from './snow-physics'

export type SnowTrackingResult = {
  type: 'tracking'; hands: Float32Array; labels: string[]; face?: Float32Array; jaw?: number
  mask?: Float32Array; maskWidth?: number; maskHeight?: number
  collider?: SnowColliderSnapshot
}
const faceIndices = [10, 152, 234, 454, 13, 14, 61, 291, 1]
const yieldToBrowser = () => new Promise<void>(resolve => setTimeout(resolve, 0))
let initialization: Promise<unknown> = Promise.resolve()

// Shared worker/compatibility implementation. MediaPipe uses a global factory
// slot, so task initializations must be sequential.
export class SnowTracker {
  private hands?: HandLandmarker
  private face?: FaceLandmarker
  private human?: ImageSegmenter
  private disposed = false
  private lastFace = -Infinity
  private lastMask = -Infinity

  init(base: string, progress: (message: string) => void) {
    const pending = initialization.then(() => this.initialize(base, progress))
    initialization = pending.catch(() => {})
    return pending
  }

  private async initialize(base: string, progress: (message: string) => void) {
    try {
      const files = await FilesetResolver.forVisionTasks(base + 'mediapipe', true)
      const loader = await import(/* @vite-ignore */ files.wasmLoaderPath)
      if (typeof loader.default !== 'function') throw Error('MediaPipe module factory is unavailable')
      // We have already imported the factory. Prevent MediaPipe from loading
      // this ESM URL again as a classic <script> on the main-thread fallback.
      const runtime = { ...files, wasmLoaderPath: '' }
      const prepare = () => {
        if (this.disposed) throw Error('Tracking session was closed')
        // import() caches ESM. MediaPipe clears this global after creating each
        // instance; restore the exported factory before EVERY subsequent task.
        ;(globalThis as typeof globalThis & { ModuleFactory?: unknown }).ModuleFactory = loader.default
      }
      const path = base + 'mediapipe/'
      progress('손 움직임을 준비하고 있어요…'); prepare()
      this.hands = await HandLandmarker.createFromOptions(runtime, {
        baseOptions: { modelAssetPath: path + 'hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2,
      })
      progress('입김과 겨울 옷을 준비하고 있어요…'); prepare()
      this.face = await FaceLandmarker.createFromOptions(runtime, {
        baseOptions: { modelAssetPath: path + 'face_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
      })
      progress('눈이 쌓일 사람 윤곽을 준비하고 있어요…'); prepare()
      this.human = await ImageSegmenter.createFromOptions(runtime, {
        baseOptions: { modelAssetPath: path + 'selfie_segmenter_landscape.tflite', delegate: 'CPU' },
        runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
      })
      if (this.disposed) throw Error('Tracking session was closed')
    } catch (error) { this.close(); throw error }
  }

  async detect(frame: ImageSource, time: number, cooperative = false): Promise<SnowTrackingResult> {
    if (this.disposed || !this.hands || !this.face || !this.human) throw Error('Snow tracking is not ready')
    const detected = this.hands.detectForVideo(frame, time)
    const points = new Float32Array(detected.landmarks.length * 42)
    detected.landmarks.forEach((hand, h) => hand.forEach((p, i) => { points[h * 42 + i * 2] = p.x; points[h * 42 + i * 2 + 1] = p.y }))
    const result: SnowTrackingResult = { type: 'tracking', hands: points, labels: detected.handedness.map(h => h[0]?.categoryName || '') }
    if (cooperative) await yieldToBrowser()
    if (this.disposed) throw Error('Tracking session was closed')
    if (time - this.lastFace >= 90) {
      const f = this.face.detectForVideo(frame, time)
      const landmarks = f.faceLandmarks[0]
      const features = new Float32Array(landmarks ? faceIndices.length * 2 : 0)
      if (landmarks) faceIndices.forEach((index, i) => { features[i * 2] = landmarks[index].x; features[i * 2 + 1] = landmarks[index].y })
      result.face = features
      result.jaw = f.faceBlendshapes[0]?.categories.find(c => c.categoryName === 'jawOpen')?.score ?? 0
      this.lastFace = time
    }
    if (cooperative) await yieldToBrowser()
    if (this.disposed) throw Error('Tracking session was closed')
    if (time - this.lastMask >= 75) {
      this.human.segmentForVideo(frame, time, segmentation => {
        const mask = segmentation.confidenceMasks?.[0]
        if (mask) {
          result.mask = mask.getAsFloat32Array().slice()
          result.maskWidth = mask.width; result.maskHeight = mask.height
        }
        // The callback overload owns/releases the masks on return. Only our
        // copied buffer survives the callback and is transferred to the UI.
      })
      this.lastMask = time
    }
    return result
  }

  close() {
    this.disposed = true
    this.hands?.close(); this.hands = undefined
    this.face?.close(); this.face = undefined
    this.human?.close(); this.human = undefined
  }
}
