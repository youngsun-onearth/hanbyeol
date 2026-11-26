import { mkdirSync, copyFileSync, chmodSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { certificateDirectory, certPath, keyPath, lanAddresses, getDevelopmentHttps } from '../server/dev-https.mjs'

if (process.argv.includes('--check')) {
  getDevelopmentHttps()
  console.log('HTTPS certificate checked: localhost and current LAN IPs.')
} else {
  const localBinary = process.platform === 'win32' && process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'mkcert', 'mkcert.exe') : ''
  const executable = process.env.MKCERT_BIN || (localBinary && existsSync(localBinary) ? localBinary : 'mkcert')
  function run(args, capture = false) {
    const result = spawnSync(executable, args, { encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit', windowsHide: true })
    if (result.error || result.status !== 0) throw Error('mkcert failed. Install mkcert or set MKCERT_BIN to its executable path, then run "npm run https:setup".', { cause: result.error })
    return result.stdout?.trim()
  }
  mkdirSync(certificateDirectory, { recursive: true, mode: 0o700 })
  run(['-install'])
  const ips = lanAddresses()
  run(['-cert-file', certPath, '-key-file', keyPath, 'localhost', '127.0.0.1', '::1', ...ips])
  chmodSync(keyPath, 0o600)
  // Share only this public root certificate; never rootCA-key.pem or dev-key.pem.
  copyFileSync(join(run(['-CAROOT'], true), 'rootCA.pem'), join(certificateDirectory, 'rootCA.crt'))
  getDevelopmentHttps()
  console.log(`HTTPS ready. Run npm run dev. LAN: ${ips.map(ip => `https://${ip}:5173`).join(', ') || 'connect to Wi-Fi first'}`)
  console.log('Client trust certificate: .certs/rootCA.crt (not served over HTTP).')
}
