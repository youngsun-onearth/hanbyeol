import { MammaTracker } from './mamma-tracker'
let tracker: MammaTracker | undefined
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      tracker = new MammaTracker(); await tracker.init(data.base)
      self.postMessage({ type: 'ready' })
    } else if (data.type === 'frame') {
      const frame: ImageBitmap = data.frame
      try {
        if (!tracker) throw Error('Hand tracking is not ready')
        const result = tracker.detect(frame, data.time, data.withFace)
        const transfer = [result.landmarks.buffer as ArrayBuffer, result.world.buffer as ArrayBuffer]
        if (result.face) transfer.push(result.face.buffer as ArrayBuffer)
        ;(self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage(result, transfer)
      } finally { frame.close() }
    }
  } catch (error) {
    tracker?.close(); tracker = undefined
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
