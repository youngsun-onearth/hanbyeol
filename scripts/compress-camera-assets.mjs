import { prepareCompressedAssets } from '../server/asset-compression.mjs'
import { fileURLToPath } from 'node:url'
const result = await prepareCompressedAssets(fileURLToPath(new URL('../public/mediapipe/', import.meta.url)))
console.log(JSON.stringify({ ...result, savedPercent: +(100 * result.savedBytes / Math.max(1, result.originalBytes)).toFixed(1) }))
