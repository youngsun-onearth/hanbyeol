import { RubberTracker } from './rubber-tracker'
let tracker: RubberTracker | undefined
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') { tracker = new RubberTracker(); await tracker.init(data.base); self.postMessage({ type: 'ready' }) }
    else if (data.type === 'frame') {
      const frame: ImageBitmap = data.frame
      try { if (!tracker) throw Error('Tracker unavailable'); self.postMessage({ type: 'result', ...tracker.detect(frame, data.time) }) }
      finally { frame.close() }
    }
  } catch (error) { tracker?.close(); tracker = undefined; self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) }) }
}
