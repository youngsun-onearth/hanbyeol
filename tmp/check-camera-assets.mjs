import {readFile,readdir} from 'node:fs/promises'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import {transformWithOxc} from 'vite'
const root=new URL('../public/mediapipe/',import.meta.url)
let count=0
for(const name of await readdir(root)){
 if(!/\.(?:wasm|task|tflite|js)$/.test(name))continue
 const original=await readFile(new URL(name,root))
 for(const [suffix,decode] of [['.br',brotliDecompressSync],['.gz',gunzipSync]]){
  const decoded=decode(await readFile(new URL(name+suffix,root)))
  if(!original.equals(decoded))throw Error('Compression mismatch: '+name+suffix)
  count++
 }
}
await transformWithOxc(await readFile(new URL('../src/main.ts',import.meta.url),'utf8'),'src/main.ts',{lang:'ts',target:'es2020'})
console.log(`${count} compressed camera files verified byte-for-byte. Entry module ES2020 transform passed.`)
