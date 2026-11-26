import { FilesetResolver, HandLandmarker, FaceLandmarker } from '@mediapipe/tasks-vision'
import type { ImageSource } from '@mediapipe/tasks-vision'

export type MammaPacket = { type: 'hands'; landmarks: Float32Array; world: Float32Array; labels: string[]; face?: Float32Array; mouth?: number; faceError?: boolean }
let initialization: Promise<unknown> = Promise.resolve()
function trackingCanvas(): HTMLCanvasElement | OffscreenCanvas {
  // Some embedded browsers expose OffscreenCanvas while only DOM canvases can
  // create a working WebGL context. Do not let MediaPipe select it again after
  // the worker has already failed and we have switched to the main thread.
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas')
    : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : undefined
  if (!canvas || !(canvas.getContext('webgl2') || canvas.getContext('webgl'))) throw Error('Tracking canvas WebGL is unavailable')
  return canvas
}
export class MammaTracker {
  private tracker?: HandLandmarker
  private face?: FaceLandmarker
  private base = ''
  private faceRequested = false
  private faceError = false
  private lastFace = -Infinity
  private closed = false
  init(base: string) {
    this.base = base
    const pending = initialization.then(async () => {
      const files = await FilesetResolver.forVisionTasks(base + 'mediapipe', true)
      const loader = await import(/* @vite-ignore */ files.wasmLoaderPath)
      if (this.closed) throw Error('Tracking session closed')
      if (typeof loader.default !== 'function') throw Error('MediaPipe module factory unavailable')
      Object.assign(globalThis, { ModuleFactory: loader.default })
      this.tracker = await HandLandmarker.createFromOptions({ ...files, wasmLoaderPath: '' }, {
        canvas: trackingCanvas(),
        baseOptions: { modelAssetPath: base + 'mediapipe/hand_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5,
      })
      if (this.closed) { this.close(); throw Error('Tracking session closed') }
    })
    initialization = pending.catch(() => {})
    return pending
  }
  private prepareFace() {
    this.faceRequested = true
    const pending = initialization.then(async () => {
      if (this.closed) return
      const files = await FilesetResolver.forVisionTasks(this.base + 'mediapipe', true)
      const loader = await import(/* @vite-ignore */ files.wasmLoaderPath)
      if (this.closed) return
      // The WASM factory is consumed by each task, even with a cached import.
      Object.assign(globalThis, { ModuleFactory: loader.default })
      const face = await FaceLandmarker.createFromOptions({ ...files, wasmLoaderPath: '' }, {
        canvas: trackingCanvas(),
        baseOptions: { modelAssetPath: this.base + 'mediapipe/face_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false,
      })
      if (this.closed) face.close(); else this.face = face
    })
    initialization = pending.catch(error => { if (!this.closed) { this.faceError = true; console.warn('[Mamma Mia!] Face tracking unavailable:', error) } })
  }
  detect(frame: ImageSource, time: number, withFace = false): MammaPacket {
    if (!this.tracker || this.closed) throw Error('Hand tracking is not ready')
    const result = this.tracker.detectForVideo(frame, time)
    const landmarks = new Float32Array(result.landmarks.length * 63)
    const world = new Float32Array(result.worldLandmarks.length * 63)
    for (let h = 0; h < result.landmarks.length; h++) for (let i = 0; i < 21; i++) {
      const point = result.landmarks[h][i], offset = h * 63 + i * 3
      landmarks[offset] = point.x; landmarks[offset + 1] = point.y; landmarks[offset + 2] = point.z
      const metric = result.worldLandmarks[h]?.[i]
      if (metric) { world[offset] = metric.x; world[offset + 1] = metric.y; world[offset + 2] = metric.z }
    }
    let face: Float32Array | undefined
    let mouth: number | undefined
    if (withFace && !this.faceRequested) this.prepareFace()
    if (withFace && this.face && time - this.lastFace >= 100) {
      this.lastFace = time
      try {
        const points = this.face.detectForVideo(frame, time).faceLandmarks[0]
        face = new Float32Array(points ? 12 : 0)
        if (points) [2, 0, 61, 291].forEach((index, i) => { face![i*3] = points[index].x; face![i*3+1] = points[index].y; face![i*3+2] = points[index].z })
        if (points) {
          const image = frame as { width?: number; height?: number; videoWidth?: number; videoHeight?: number }
          const aspect = (image.videoWidth || image.width || 640) / (image.videoHeight || image.height || 360)
          const distance = (a: number, b: number) => Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y)
          mouth = distance(13, 14) / Math.max(.0001, distance(61, 291))
        }
      } catch (error) {
        this.faceError = true; this.face.close(); this.face = undefined
        console.warn('[Mamma Mia!] Face tracking unavailable:', error)
      }
    }
    return { type: 'hands', landmarks, world, labels: result.handedness.map(hand => hand[0]?.categoryName || ''), face, mouth, faceError: this.faceError }
  }
  close() { this.closed = true; this.tracker?.close(); this.tracker = undefined; this.face?.close(); this.face = undefined }
}
