import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile, unlink, rmdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, relative } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createServer, createLogger } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const token = randomUUID()
const profile = resolve(root, 'tmp/bath-interactions-qa-profile')
const probeDirectory = resolve(profile, `codex-watch-check-${token}`)
const lockedFile = resolve(probeDirectory, 'Cookies')
const source = resolve(root, `src/vite-watch-check-${token}.ts`)
const html = resolve(root, `vite-watch-check-${token}.html`)
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function until(predicate, description) {
  for (let i = 0; i < 100; i++) { if (predicate()) return; await delay(50) }
  throw new Error(`Timed out: ${description}`)
}
const errors = [], changes = [], reloads = []
const logger = createLogger('silent')
logger.error = message => errors.push(String(message))
let server, locker
try {
  await mkdir(probeDirectory, { recursive: true })
  await writeFile(lockedFile, 'watch verification fixture')
  if (process.platform === 'win32') {
    // Lock only our disposable fixture, never a real browser database.
    const escaped = lockedFile.replaceAll("'", "''")
    locker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `$f = [IO.File]::Open('${escaped}', [IO.FileMode]::Open, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None); try { [Console]::WriteLine('LOCKED'); [Console]::Out.Flush(); [Console]::ReadLine() | Out-Null } finally { $f.Dispose() }`], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    let locked = false
    locker.stdout.on('data', bytes => { if (bytes.toString().includes('LOCKED')) locked = true })
    await until(() => locked, 'exclusive browser-like file lock')
  }
  // Initialize Vite's real watcher and HMR pipeline without listening on any port.
  server = await createServer({ root, customLogger: logger, clearScreen: false,
    server: { middlewareMode: true, hmr: true, ws: false }, optimizeDeps: { noDiscovery: true, entries: [] } })
  server.watcher.on('error', error => errors.push(String(error)))
  server.watcher.on('all', (event, path) => changes.push({ event, path: path.replaceAll('\\', '/') }))
  const hot = server.environments.client.hot, originalSend = hot.send.bind(hot)
  hot.send = (...args) => { if (args[0]?.type === 'full-reload') reloads.push(args[0]); return originalSend(...args) }
  await delay(1500)
  const normalizedProfile = profile.replaceAll('\\', '/')
  assert.ok(!Object.keys(server.watcher.getWatched()).some(path => path.replaceAll('\\', '/').startsWith(normalizedProfile)), 'profile must never be traversed')
  await writeFile(resolve(probeDirectory, 'Network'), 'profile update')
  await writeFile(source, 'export const watcherProbe = 1\n')
  await writeFile(html, '<!doctype html><title>watch check</title>')
  const sourcePath = source.replaceAll('\\', '/'), htmlPath = html.replaceAll('\\', '/')
  await until(() => changes.some(change => change.path === sourcePath && change.event === 'add'), 'source added')
  await until(() => changes.some(change => change.path === htmlPath && change.event === 'add'), 'HTML added')
  await delay(150)
  await writeFile(source, 'export const watcherProbe = 2\n')
  await writeFile(html, '<!doctype html><title>watch check updated</title>')
  await until(() => changes.some(change => change.path === sourcePath && change.event === 'change'), 'source change notification')
  await until(() => reloads.length > 0, 'Vite full-reload notification')
  await delay(1000)
  assert.ok(!changes.some(change => change.path.startsWith(normalizedProfile)), 'profile events must be ignored')
  assert.deepEqual(errors, [], 'no EBUSY or other watcher errors')
  console.log('PASS: locked profile excluded; normal source changes detected; HTML full-reload emitted; no EBUSY observed.')
  console.log(`Verified with ${relative(root, server.config.configFile)}; no HTTP development server started.`)
} finally {
  if (server) await server.close()
  if (locker && locker.exitCode === null) { const exited = once(locker, 'exit'); locker.stdin.end('\n'); await exited }
  // Remove only the exact disposable fixtures created above, never the existing profile.
  for (const path of [source, html, lockedFile, resolve(probeDirectory, 'Network')]) await unlink(path).catch(error => { if (error.code !== 'ENOENT') throw error })
  await rmdir(probeDirectory)
}
