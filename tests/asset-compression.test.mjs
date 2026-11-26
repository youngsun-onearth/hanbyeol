import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtemp, writeFile, rm, stat, readFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { gunzipSync, brotliDecompressSync } from 'node:zlib'
import { selectEncoding, compressionMiddleware, prepareCompressedAssets } from '../server/asset-compression.mjs'

test('compression negotiation honors q=0, preference, wildcard, and no support', () => {
  assert.equal(selectEncoding('gzip, br'), 'br')
  assert.equal(selectEncoding('br;q=0, gzip;q=.5'), 'gzip')
  assert.equal(selectEncoding('br;q=.2, gzip;q=.9'), 'gzip')
  assert.equal(selectEncoding('gzip;q=0, br;q=0'), undefined)
  assert.equal(selectEncoding(''), undefined)
})

test('public model sidecars are lossless, reused, and served to concurrent development requests', async()=>{
 const root=await mkdtemp(join(tmpdir(),'camera-compression-')),directory=join(root,'mediapipe')
 await mkdir(directory)
 const bytes=Buffer.from('shared camera model data '.repeat(2000)),file=join(directory,'face.task')
 await writeFile(file,bytes)
 let server
 try{
  const result=await prepareCompressedAssets(root)
  assert.ok(result.savedBytes>0)
  assert.deepEqual(brotliDecompressSync(await readFile(file+'.br')),bytes)
  assert.deepEqual(gunzipSync(await readFile(file+'.gz')),bytes)
  const modified=(await stat(file+'.br')).mtimeMs
  await prepareCompressedAssets(root)
  assert.equal((await stat(file+'.br')).mtimeMs,modified)
  const middleware=compressionMiddleware(root,{development:true})
  server=http.createServer((req,res)=>middleware(req,res,()=>{res.statusCode=404;res.end()}))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const request=()=>new Promise((resolve,reject)=>{
   http.get({hostname:'127.0.0.1',port:server.address().port,path:'/mediapipe/face.task',headers:{'Accept-Encoding':'br'}},res=>{
    const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,encoding:res.headers['content-encoding'],bytes:Buffer.concat(chunks)}))
   }).on('error',reject)
  })
  for(const response of await Promise.all(Array.from({length:8},request))){
   assert.equal(response.status,200);assert.equal(response.encoding,'br');assert.deepEqual(brotliDecompressSync(response.bytes),bytes)
  }
 }finally{
  if(server)await new Promise(resolve=>server.close(resolve))
  assert.ok(resolve(root).startsWith(resolve(tmpdir())+sep)&&root.includes('camera-compression-'))
  await rm(root,{recursive:true,force:true})
 }
})
test('compressed WASM is lossless and correctly typed; identity, conditional GET and HEAD work', async () => {
  const root = await mkdtemp(join(tmpdir(), 'snow-compression-'))
  const bytes = Buffer.from('WASM model bytes '.repeat(2000))
  await writeFile(join(root, 'runtime.wasm'), bytes)
  const middleware = compressionMiddleware(root, { development: false })
  const { gzipSync, brotliCompressSync } = await import('node:zlib')
  await writeFile(join(root, 'runtime.wasm.gz'), gzipSync(bytes))
  await writeFile(join(root, 'runtime.wasm.br'), brotliCompressSync(bytes))
  const server = http.createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end('fallback') }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const request = (encoding, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: '/runtime.wasm', method, headers: { 'Accept-Encoding': encoding, ...headers } }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks) }))
    }); req.on('error', reject); req.end()
  })
  try {
    for (const encoding of ['gzip', 'br']) {
      const result = await request(encoding)
      assert.equal(result.status, 200)
      assert.equal(result.headers['content-type'], 'application/wasm')
      assert.equal(result.headers['content-encoding'], encoding)
      assert.deepEqual(encoding === 'br' ? brotliDecompressSync(result.bytes) : gunzipSync(result.bytes), bytes)
      assert.equal((await request(encoding, { 'If-None-Match': result.headers.etag })).status, 304)
      assert.equal((await request(encoding, {}, 'HEAD')).bytes.length, 0)
    }
    const identity = await request('identity')
    assert.equal(identity.status, 404) // unmodified static middleware receives it
    assert.equal(identity.headers.vary, 'Accept-Encoding')
  } finally {
    await new Promise(resolve => server.close(resolve))
    assert.ok(resolve(root).startsWith(resolve(tmpdir()) + sep))
    assert.ok(root.includes('snow-compression-'))
    await rm(root, { recursive: true, force: true })
  }
})
