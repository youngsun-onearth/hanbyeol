import { defineConfig } from 'vite'
import { attachBathServer } from './server/bath-server.mjs'
import { assetCompressionPlugin } from './server/asset-compression.mjs'
import { getDevelopmentHttps } from './server/dev-https.mjs'

export default defineConfig(({ command, isPreview }) => ({
  build: { target: 'es2020' },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    https: command === 'serve' && !isPreview ? getDevelopmentHttps() : undefined,
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx}', '**/.git/**', '**/.certs/**'],
    },
    watch: {
      // Ignore the directory itself as well as its children, before reading locked browser databases.
      // Match both Windows and normalized Vite paths; keep normal tmp and src files watched.
      ignored: [/(?:^|[\\/])tmp[\\/](?:bath-[^\\/]*qa-profile|claw-edge-[^\\/]+)(?:[\\/]|$)/],
    },
  },
  preview: { host: '0.0.0.0' },
  plugins: [assetCompressionPlugin(), {
    name: 'local-bathhouse-multiplayer',
    configureServer(server) { if (server.httpServer) attachBathServer(server.httpServer) },
    configurePreviewServer(server) { attachBathServer(server.httpServer) },
  }],
}))
