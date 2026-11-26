import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { attachBathServer } from '../server/bath-server.mjs'
import { BATH_ZONES } from '../src/bath-world.ts'
import { applyBathPatch } from '../src/bath-sync.ts'

test('two clients share join, movement, bath activity and disconnect snapshots', async () => {
  const server = createServer()
  const bath = attachBathServer(server)
  server.listen(0, '127.0.0.1'); await once(server, 'listening')
  const url = `ws://127.0.0.1:${server.address().port}/bath-socket`
  const clients = []
  function waitFor(client, predicate) {
    if (client.latest && predicate(client.latest)) return Promise.resolve(client.latest)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { client.off('view', handler); reject(new Error('snapshot timeout')) }, 2500)
      function handler(data) { if (predicate(data)) { clearTimeout(timer); client.off('view', handler); resolve(data) } }
      client.on('view', handler)
    })
  }
  async function join(nickname, avatar) {
    const client = new WebSocket(url); clients.push(client)
    client.players = new Map()
    client.on('message', raw => {
      const message = JSON.parse(raw.toString())
      if (message.type === 'welcome') for (const player of message.players) client.players.set(player.id, player)
      if (message.type === 'patch') applyBathPatch(client.players, message)
      client.latest = message.type === 'patch' ? { type: 'state', players: [...client.players.values()] } : message
      client.emit('view', client.latest)
    })
    await once(client, 'open')
    const welcome = waitFor(client, m => m.type === 'welcome')
    client.send(JSON.stringify({ type: 'join', nickname, avatar })); return { client, welcome: await welcome }
  }
  try {
    const avatar = { skin: '#9d674b', towel: '#a69ee6', hair: '#211d27', hairstyle: 'bun', pattern: 3 }
    const a = await join('한별', avatar), b = await join('친구')
    assert.notEqual(a.welcome.id, b.welcome.id)
    assert.equal(b.welcome.players.length, 2)
    const sharedAvatar = b.welcome.players.find(p => p.id === a.welcome.id).avatar
    for (const [key, value] of Object.entries(avatar)) assert.equal(sharedAvatar[key], value)
    const seenJoin = await waitFor(a.client, m => m.type === 'state' && m.players.length === 2)
    const before = seenJoin.players.find(p => p.id === a.welcome.id).x
    const moved = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.x > before + .05))
    a.client.send(JSON.stringify({ type: 'input', x: 1, z: 0 })); await moved
    // Place at the entrance in the authoritative test world, then use the actual socket protocol.
    Object.assign(bath.world.members.get(a.welcome.id).player, BATH_ZONES.outdoor.entrance)
    const entered = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.zone === 'outdoor'))
    a.client.send(JSON.stringify({ type: 'input', x: 0, z: 0 }))
    a.client.send(JSON.stringify({ type: 'enter', zone: 'outdoor' })); await entered
    const exited = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.zone === null))
    a.client.send(JSON.stringify({ type: 'exit' })); await exited
    Object.assign(bath.world.members.get(a.welcome.id).player, BATH_ZONES.shower.entrance)
    const shower = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.zone === 'shower'))
    a.client.send(JSON.stringify({ type: 'enter', zone: 'shower' })); await shower
    const foamed = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.foam > .14))
    a.client.send(JSON.stringify({ type: 'action', pressed: true })); await foamed
    a.client.send(JSON.stringify({ type: 'action', pressed: false }))
    const dry = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.zone === null && p.foam === 0))
    a.client.send(JSON.stringify({ type: 'exit' })); await dry
    Object.assign(bath.world.members.get(a.welcome.id).player, BATH_ZONES.scrub.entrance)
    const scrub = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.zone === 'scrub'))
    a.client.send(JSON.stringify({ type: 'enter', zone: 'scrub' })); await scrub
    const flipped = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.flipped))
    a.client.send(JSON.stringify({ type: 'action', pressed: true })); await flipped
    const leaveScrub = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.zone === null))
    a.client.send(JSON.stringify({ type: 'exit' })); await leaveScrub
    Object.assign(bath.world.members.get(a.welcome.id).player, BATH_ZONES.sauna.entrance)
    const sauna = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.zone === 'sauna' && p.heat > 0))
    a.client.send(JSON.stringify({ type: 'enter', zone: 'sauna' })); await sauna
    const cooled = waitFor(b.client, m => m.type === 'state' && m.players.some(p => p.id === a.welcome.id && p.cooling > 0 && p.heat === 0))
    a.client.send(JSON.stringify({ type: 'cool' })); await cooled
    const left = waitFor(b.client, m => m.type === 'state' && m.players.length === 1)
    a.client.close(); await left
  } finally {
    for (const client of clients) client.terminate()
    bath.close()
    await new Promise(resolve => server.close(resolve))
  }
})
