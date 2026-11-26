import { SnowTracker } from './snow-tracker'
import { HumanSnowCollider } from './snow-physics'

let tracker: SnowTracker | undefined
const collider = new HumanSnowCollider()
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      tracker = new SnowTracker()
      await tracker.init(data.base, message => self.postMessage({ type: 'progress', message }))
      self.postMessage({ type: 'ready' })
    } else if (data.type === 'frame') {
      const frame: ImageBitmap = data.frame
      try {
        if (!tracker) throw Error('Snow tracking is not ready')
        const result = await tracker.detect(frame, data.time)
        if (result.mask && result.maskWidth && result.maskHeight) {
          const { width, height, cropX, cropY } = data.viewport
          if (collider.width !== width || collider.height !== height) collider.resize(width, height)
          collider.update(result.mask, result.maskWidth, result.maskHeight, cropX, cropY)
          result.collider = collider.snapshot()
          delete result.mask; delete result.maskWidth; delete result.maskHeight
        }
        const transfer: ArrayBuffer[] = [result.hands.buffer as ArrayBuffer]
        if (result.face) transfer.push(result.face.buffer as ArrayBuffer)
        if (result.mask) transfer.push(result.mask.buffer as ArrayBuffer)
        if (result.collider) transfer.push(result.collider.field.buffer as ArrayBuffer)
        ;(self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage(result, transfer)
      } finally { frame.close() }
    }
  } catch (error) {
    tracker?.close(); tracker = undefined
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
