import { createReadStream } from 'node:fs'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
import { gzip, brotliCompress, constants } from 'node:zlib'
import { promisify } from 'node:util'

const compressGzip = promisify(gzip), compressBrotli = promisify(brotliCompress)
const types = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.tflite': 'application/octet-stream' }
export function selectEncoding(header = '') {
  const quality = new Map()
  for (const entry of header.toLowerCase().split(',')) {
    const [name, ...params] = entry.trim().split(';')
    const q = params.find(p => p.trim().startsWith('q='))
    quality.set(name, q ? Number(q.trim().slice(2)) : 1)
  }
  const br = quality.get('br') ?? quality.get('*') ?? 0
  const gz = quality.get('gzip') ?? quality.get('*') ?? 0
  return br > 0 && br >= gz ? 'br' : gz > 0 ? 'gzip' : undefined
}
const encode = (bytes, encoding) => encoding === 'br'
  ? compressBrotli(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
  : compressGzip(bytes, { level: 9 })

export function compressionMiddleware(root, { development = false, base = '/' } = {}) {
  const absoluteRoot = resolve(root)
  const cache = new Map()
  const inflight = new Map()
  let cachedBytes = 0
  return (req, res, next) => {
    void (async () => {
      if (!['GET', 'HEAD'].includes(req.method) || req.headers.range) return next()
      let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      if (!pathname.startsWith(base)) return next()
      pathname = '/' + pathname.slice(base.length)
      if (development && !pathname.startsWith('/mediapipe/')) return next()
      if (pathname === '/') pathname = '/index.html'
      const extension = extname(pathname)
      if (!types[extension]) return next()
      const vary = String(res.getHeader('Vary') || '')
      if (!vary.toLowerCase().split(',').some(value => value.trim() === 'accept-encoding')) {
        res.setHeader('Vary', vary ? vary + ', Accept-Encoding' : 'Accept-Encoding')
      }
      const encoding = selectEncoding(req.headers['accept-encoding'])
      if (!encoding) return next()
      const file = resolve(absoluteRoot, '.' + pathname)
      if (!file.startsWith(absoluteRoot + sep)) return next()
      const metadata = await stat(file)
      if (!metadata.isFile() || metadata.size < 1024) return next()
      const etag = `W/"${metadata.size}-${metadata.mtimeMs}-${encoding}"`
      const suffix = encoding === 'br' ? '.br' : '.gz'
      let packed, packedFile, packedSize
      if (development) {
        const key = file + suffix
        // Shared, precompressed public models avoid recompression on the first camera visit.
        const sidecar = await stat(key).catch(() => undefined)
        if (sidecar?.isFile() && sidecar.mtimeMs >= metadata.mtimeMs) {
          packedFile = key; packedSize = sidecar.size
        } else {
          const previous = cache.get(key)
          if (previous?.etag === etag) packed = previous.bytes
          else {
            const jobKey = key + etag
            let job = inflight.get(jobKey)
            if (!job) {
              job = readFile(file).then(bytes => encode(bytes, encoding))
              inflight.set(jobKey, job)
            }
            try { packed = await job } finally { if (inflight.get(jobKey) === job) inflight.delete(jobKey) }
            // Concurrent requests share the same compressed bytes and cache accounting.
            const current = cache.get(key)
            if (current?.etag !== etag) {
              if (current) { cachedBytes -= current.bytes.length; cache.delete(key) }
              while (cachedBytes + packed.length > 24 * 1024 * 1024 && cache.size) {
                const first = cache.keys().next().value
                cachedBytes -= cache.get(first).bytes.length; cache.delete(first)
              }
              if (packed.length <= 24 * 1024 * 1024) { cache.set(key, { etag, bytes: packed }); cachedBytes += packed.length }
            }
          }
          packedSize = packed.length
        }
      } else {
        packedFile = file + suffix
        packedSize = (await stat(packedFile)).size
      }
      // Very small/already compressed models can be served verbatim instead.
      if (packedSize >= metadata.size) return next()
      res.setHeader('Content-Type', types[extension])
      res.setHeader('Content-Encoding', encoding)
      res.setHeader('ETag', etag)
      res.setHeader('Cache-Control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate')
      if (req.headers['if-none-match'] === etag) { res.statusCode = 304; res.end(); return }
      res.setHeader('Content-Length', packedSize)
      if (req.method === 'HEAD') res.end()
      else if (packed) res.end(packed)
      else createReadStream(packedFile).on('error', () => res.destroy()).pipe(res)
    })().catch(() => { if (!res.headersSent) next(); else res.destroy() })
  }
}

async function* files(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) yield* files(path)
    else if (types[extname(path)]) yield path
  }
}
/** Lossless, reusable preparation for public models or a completed production output. */
export async function prepareCompressedAssets(directory) {
  let originalBytes = 0, brotliBytes = 0, gzipBytes = 0, count = 0
  for await (const file of files(resolve(directory))) {
    const metadata = await stat(file)
    if (metadata.size < 1024) continue
    let bytes
    const compressed = await Promise.all(['br', 'gzip'].map(async encoding => {
      const target = file + (encoding === 'br' ? '.br' : '.gz')
      const previous = await stat(target).catch(() => undefined)
      if (previous?.isFile() && previous.mtimeMs >= metadata.mtimeMs) return Math.min(metadata.size, previous.size)
      bytes ??= readFile(file)
      const result = await encode(await bytes, encoding)
      if (result.length < metadata.size) await writeFile(target, result)
      return Math.min(metadata.size, result.length)
    }))
    count++; originalBytes += metadata.size; brotliBytes += compressed[0]; gzipBytes += compressed[1]
  }
  return { files: count, originalBytes, brotliBytes, gzipBytes, savedBytes: originalBytes - brotliBytes }
}
export function assetCompressionPlugin() {
  let config
  return {
    name: 'lossless-static-compression',
    configResolved(value) { config = value },
    configureServer(server) {
      server.middlewares.use(compressionMiddleware(config.publicDir, { development: true, base: config.base }))
    },
    configurePreviewServer(server) {
      server.middlewares.use(compressionMiddleware(resolve(config.root, config.build.outDir), { base: config.base }))
    },
    async closeBundle() {
      if (config.command !== 'build') return
      const result = await prepareCompressedAssets(resolve(config.root, config.build.outDir))
      console.log(`Lossless Brotli/gzip assets prepared (${(result.savedBytes / 1024 / 1024).toFixed(1)} MiB smaller with Brotli).`)
    },
  }
}
