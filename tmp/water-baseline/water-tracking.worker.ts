import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

let tracker: HandLandmarker | undefined
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      const files = await FilesetResolver.forVisionTasks(data.base + 'mediapipe')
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
        self.postMessage({ type: 'hands', hands: result.landmarks, labels: result.handedness.map(h => h[0]?.categoryName) })
      } finally { frame.close() }
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error) })
  }
}
