import { readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { X509Certificate, createPrivateKey, createPublicKey } from 'node:crypto'
import { fileURLToPath } from 'node:url'

export const certificateDirectory = fileURLToPath(new URL('../.certs/', import.meta.url))
export const certPath = fileURLToPath(new URL('../.certs/dev-cert.pem', import.meta.url))
export const keyPath = fileURLToPath(new URL('../.certs/dev-key.pem', import.meta.url))
export function lanAddresses(interfaces = networkInterfaces()) {
  return [...new Set(Object.values(interfaces).flat().filter(entry => entry && !entry.internal && entry.family === 'IPv4'
    && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address)).map(entry => entry.address))]
}
export function getDevelopmentHttps() {
  try {
    const cert = readFileSync(certPath), key = readFileSync(keyPath)
    const certificate = new X509Certificate(cert)
    if (Date.parse(certificate.validTo) < Date.now() + 86400000 || Date.parse(certificate.validFrom) > Date.now()) throw Error('Certificate expired or not yet valid')
    if (!certificate.checkHost('localhost') || !certificate.checkIP('127.0.0.1') || !certificate.checkIP('::1')
      || lanAddresses().some(ip => !certificate.checkIP(ip))) throw Error('Certificate does not cover the current local IP')
    const publicKey = createPublicKey(createPrivateKey(key)).export({ type: 'spki', format: 'der' })
    if (!publicKey.equals(certificate.publicKey.export({ type: 'spki', format: 'der' }))) throw Error('Certificate/key mismatch')
    return { cert, key }
  } catch (error) {
    throw Error('Local HTTPS certificate is missing or outdated. Run "npm run https:setup", then "npm run dev".', { cause: error })
  }
}
