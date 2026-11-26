import { WebSocketServer, WebSocket } from 'ws'
import { randomUUID } from 'node:crypto'
import { BathWorld } from '../src/bath-world.ts'
import { BathReplication } from '../src/bath-sync.ts'

export function attachBathServer(httpServer) {
  const world = new BathWorld()
  const replication = new BathReplication()
  const joinedClients = new Set()
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 })
  const send = (socket, message) => {
    if (socket.readyState !== WebSocket.OPEN) return
    // Never silently drop a delta: reconnecting restores a complete snapshot.
    if (socket.bufferedAmount >= 65536) { socket.close(1013, 'Connection too slow'); return }
    socket.send(typeof message === 'string' ? message : JSON.stringify(message))
  }
  const upgrade = (request, socket, head) => {
    if (request.url?.split('?')[0] !== '/bath-socket') return
    wss.handleUpgrade(request, socket, head, client => wss.emit('connection', client, request))
  }
  httpServer.on('upgrade', upgrade)
  wss.on('connection', socket => {
    const id = randomUUID()
    let joined = false, alive = true, windowStart = Date.now(), messageCount = 0
    const joinDeadline = setTimeout(() => { if (!joined) socket.close(1008, 'Nickname required') }, 15000)
    socket.on('pong', () => { alive = true })
    socket.on('message', raw => {
      try {
        const message = JSON.parse(raw.toString())
        if (!message || typeof message !== 'object') return
        const now = Date.now()
        if (now - windowStart >= 1000) { windowStart = now; messageCount = 0 }
        if (++messageCount > 120) return
        if (message.type === 'join' && !joined) {
          const player = world.join(id, message.nickname, message.avatar)
          if (!player) { send(socket, { type: 'error', message: '닉네임을 입력해주세요. 최대 32명까지 입장할 수 있습니다.' }); return }
          joined = true; clearTimeout(joinDeadline)
          joinedClients.add(socket)
          send(socket, { type: 'welcome', id, players: world.snapshot() })
        } else if (joined && message.type === 'input') world.input(id, message.x, message.z)
        else if (joined && message.type === 'action') world.action(id, message.pressed)
        else if (joined && message.type === 'cool') world.cool(id)
        else if (joined && message.type === 'enter') {
          const error = world.enter(id, message.zone)
          if (error) send(socket, { type: 'error', message: error })
        } else if (joined && message.type === 'exit') world.exit(id)
      } catch { /* Ignore malformed clients; the authoritative world stays intact. */ }
    })
    socket.on('error', () => {})
    socket.on('close', () => { clearTimeout(joinDeadline); joinedClients.delete(socket); world.leave(id) })
    socket.isBathAlive = () => { if (!alive) socket.terminate(); else { alive = false; socket.ping() } }
  })
  const timer = setInterval(() => {
    if (!joinedClients.size) return
    world.step(.05)
    const patch = replication.next(Array.from(world.members.values(), member => member.player))
    if (!patch) return
    const message = JSON.stringify(patch)
    for (const socket of joinedClients) send(socket, message)
  }, 50)
  const heartbeat = setInterval(() => { for (const socket of wss.clients) socket.isBathAlive() }, 20000)
  const close = () => {
    clearInterval(timer); clearInterval(heartbeat)
    httpServer.off('upgrade', upgrade)
    for (const socket of wss.clients) socket.terminate()
    wss.close()
  }
  httpServer.once('close', close)
  return { world, close }
}
