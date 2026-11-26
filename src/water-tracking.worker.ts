import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

let tracker: HandLandmarker | undefined
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      // This is a module worker: the classic WASM loader's top-level var is
      // module-scoped and leaves ModuleFactory unset. Use MediaPipe's ESM
      // loader, which explicitly registers the factory on globalThis.
      const files = await FilesetResolver.forVisionTasks(data.base + 'mediapipe', true)
      tracker = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: data.base + 'mediapipe/hand_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
      })
      self.postMessage({ type: 'ready' })
    } else if (data.type === 'frame') {
      const frame: ImageBitmap = data.frame
      try {
        const result = tracker!.detectForVideo(frame, data.time)
        // Transfer just the ten fingertip XY coordinates, retaining JS double
        // precision. Wrist/joint/Z data was copied but never used by the UI.
        const coordinates = new Float64Array(result.landmarks.length * 10)
        let offset = 0
        for (const hand of result.landmarks) {
          for (const index of [4, 8, 12, 16, 20]) {
            coordinates[offset++] = hand[index].x
            coordinates[offset++] = hand[index].y
          }
        }
        self.postMessage({ type: 'hands', coordinates, labels: result.handedness.map(h => h[0]?.categoryName) }, { transfer: [coordinates.buffer] })
      } finally { frame.close() }
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error) })
  }
}
