import test from 'node:test'
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

test('lossless cloud has identical visible RGBA pixels and a smaller transfer size; PNG fallback remains', async () => {
  const original = new URL('../public/snow-cloud.png', import.meta.url)
  const compressed = new URL('../public/snow-cloud.webp', import.meta.url)
  const [a, b] = await Promise.all([
    sharp(fileURLToPath(original)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    sharp(fileURLToPath(compressed)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  ])
  assert.equal(a.info.width, b.info.width); assert.equal(a.info.height, b.info.height)
  for (let i = 0; i < a.data.length; i += 4) {
    assert.equal(a.data[i + 3], b.data[i + 3])
    if (a.data[i + 3]) {
      assert.equal(a.data[i], b.data[i]); assert.equal(a.data[i + 1], b.data[i + 1]); assert.equal(a.data[i + 2], b.data[i + 2])
    }
  }
  assert.ok((await stat(compressed)).size < (await stat(original)).size * .7)
})
