export type BathZone = 'outdoor' | 'sauna' | 'scrub' | 'shower' | 'fountain'
export const BATH_ZONES = {
  outdoor: { name: '노천탕', entrance: { x: -4.6, z: -.45 }, seat: { x: -4.6, z: -3.1 }, capacity: 8 },
  sauna: { name: '습식 사우나', entrance: { x: 4.5, z: -.45 }, seat: { x: 4.5, z: -3.6 }, capacity: 6 },
  scrub: { name: '세신사', entrance: { x: -3.4, z: 3.3 }, seat: { x: -5.6, z: 3.3 }, capacity: 1 },
  shower: { name: '샤워부스', entrance: { x: 4.75, z: 5.3 }, seat: { x: 3.3, z: 3.6 }, capacity: 3 },
  fountain: { name: '분수탕', entrance: { x: 0, z: 2.8 }, seat: { x: 0, z: .3 }, capacity: 6 },
} as const
export interface BathAvatar { skin: string; towel: string; accent: string; hair: string; pattern: number; hairstyle?: string }
export interface BathPlayer { id: string; nickname: string; avatar: BathAvatar; x: number; z: number; angle: number; walking: boolean; zone: BathZone | null; slot: number; foam: number; flipped: boolean; heat: number; cooling: number }
export function nearBathEntrance(player: Pick<BathPlayer, 'x' | 'z'>, zone: BathZone) {
  if (zone === 'shower') return player.z >= 4.8 && player.z <= 6.1 && player.x >= 2.5 && player.x <= 7.2
  const entrance = BATH_ZONES[zone].entrance
  return Math.hypot(player.x - entrance.x, player.z - entrance.z) <= 3.25
}
type Member = { player: BathPlayer; dx: number; dz: number; lastInput: number; actionHeld: boolean; lastAction: number }
export function cleanNickname(value: unknown) {
  return typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}<>]/gu, '').trim().slice(0, 14) : ''
}
export const AVATAR_OPTIONS = { skin: ['#ffe0bf', '#edbc92', '#cd916d', '#9d674b', '#f6cfb2'], towel: ['#f58da5', '#7ccecb', '#a69ee6', '#ffca65', '#80b4e9', '#e4edbb'], hair: ['#392822', '#603b27', '#211d27', '#986c3c'], hairstyle: ['towel', 'short', 'curly', 'bun'], pattern: [0, 1, 2, 3] } as const
export function cleanAvatar(value: unknown): BathAvatar {
  const avatar = { ...randomAvatar(), hairstyle: 'towel' }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return avatar
  for (const key of Object.keys(AVATAR_OPTIONS) as (keyof typeof AVATAR_OPTIONS)[]) {
    const candidate = (value as Record<string, unknown>)[key]
    if ((AVATAR_OPTIONS[key] as readonly unknown[]).includes(candidate)) Object.assign(avatar, { [key]: candidate })
  }
  return avatar
}
export function randomAvatar(random = Math.random): BathAvatar {
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]!
  return { skin: pick(['#ffe0bf', '#edbc92', '#cd916d', '#9d674b', '#f6cfb2']), towel: pick(['#f58da5', '#7ccecb', '#a69ee6', '#ffca65', '#80b4e9', '#e4edbb']), accent: pick(['#fff8ed', '#dff5f4', '#fff0c5']), hair: pick(['#392822', '#603b27', '#211d27', '#986c3c']), pattern: Math.floor(random() * 3) }
}
export function zonePosition(zone: BathZone, slot: number) {
  const { seat } = BATH_ZONES[zone]
  if (zone === 'outdoor') return { x: seat.x + (slot % 4 - 1.5) * .87, z: seat.z + Math.floor(slot / 4) * .45 }
  if (zone === 'sauna') return { x: seat.x + (slot % 3 - 1) * 1.05, z: seat.z + Math.floor(slot / 3) * 1.15 }
  if (zone === 'shower') return { x: seat.x + slot * 1.45, z: seat.z }
  if (zone === 'fountain') { const angle = slot * Math.PI / 3; return { x: seat.x + Math.sin(angle) * 1.15, z: seat.z + Math.cos(angle) * 1.15 } }
  return { ...seat }
}
export class BathWorld {
  members = new Map<string, Member>()
  join(id: string, nickname: unknown, avatar?: unknown) {
    const name = cleanNickname(nickname)
    if (!name || this.members.size >= 32) return null
    const player: BathPlayer = { id, nickname: name, avatar: cleanAvatar(avatar), x: (Math.random() - .5) * 3, z: 5.3, angle: 0, walking: false, zone: null, slot: 0, foam: 0, flipped: false, heat: 0, cooling: 0 }
    this.members.set(id, { player, dx: 0, dz: 0, lastInput: 0, actionHeld: false, lastAction: 0 })
    return player
  }
  input(id: string, dx: unknown, dz: unknown, now = Date.now()) {
    const member = this.members.get(id)
    if (!member || typeof dx !== 'number' || typeof dz !== 'number' || !Number.isFinite(dx) || !Number.isFinite(dz)) return
    const length = Math.max(1, Math.hypot(dx, dz))
    member.dx = dx / length; member.dz = dz / length; member.lastInput = now
  }
  enter(id: string, zone: unknown): string | null {
    const member = this.members.get(id)
    if (!member || typeof zone !== 'string' || !Object.hasOwn(BATH_ZONES, zone)) return '입장할 수 없습니다.'
    const key = zone as BathZone, definition = BATH_ZONES[key], player = member.player
    if (player.zone || !nearBathEntrance(player, key)) return '입구 가까이 이동해주세요.'
    const occupied = new Set(this.snapshot().filter(p => p.zone === key).map(p => p.slot))
    const slot = Array.from({ length: definition.capacity }, (_, i) => i).filter(i => !occupied.has(i))
      .sort((a, b) => key === 'shower' ? Math.abs(zonePosition(key, a).x - player.x) - Math.abs(zonePosition(key, b).x - player.x) : a - b)[0]
    if (slot === undefined) return '모든 자리가 사용 중입니다.'
    Object.assign(player, zonePosition(key, slot), { zone: key, slot, walking: false, angle: 0, foam: key === 'shower' ? .12 : 0, flipped: false, heat: 0, cooling: 0 })
    member.actionHeld = false
    member.dx = member.dz = 0
    return null
  }
  exit(id: string) {
    const member = this.members.get(id)
    if (!member?.player.zone) return
    const exit = member.player.zone === 'shower' ? { x: member.player.x, z: 5.3 } : BATH_ZONES[member.player.zone].entrance
    Object.assign(member.player, exit, { zone: null, walking: false, foam: 0, flipped: false, heat: 0, cooling: 0 })
    member.actionHeld = false
    member.dx = member.dz = 0
  }
  action(id: string, pressed: unknown, now = Date.now()) {
    const member = this.members.get(id)
    if (!member || typeof pressed !== 'boolean') return
    if (pressed && !member.actionHeld && member.player.zone === 'scrub') member.player.flipped = !member.player.flipped
    member.actionHeld = pressed; member.lastAction = now
  }
  cool(id: string) {
    const p = this.members.get(id)?.player
    if (p?.zone === 'sauna' && p.cooling <= 0) { p.heat = 0; p.cooling = 2.6 }
  }
  step(dt: number, now = Date.now()) {
    for (const member of this.members.values()) {
      const p = member.player
      if (now - member.lastAction > 600) member.actionHeld = false
      if (p.zone === 'shower' && member.actionHeld) p.foam = Math.min(1, p.foam + Math.min(dt, .1) * .34)
      p.cooling = Math.max(0, p.cooling - Math.min(dt, .1))
      p.heat = p.zone === 'sauna' ? p.cooling > 0 ? 0 : Math.min(1, p.heat + Math.min(dt, .1) / 22) : Math.max(0, p.heat - dt * .4)
      if (p.zone === 'outdoor') {
        if (now - member.lastInput > 600) { p.walking = false; continue }
        const dx = member.dx * Math.min(dt, .1) * 2, dz = member.dz * Math.min(dt, .1) * 2
        const previousX = p.x, previousZ = p.z
        p.x = Math.max(-6.8, Math.min(-3.1, p.x + dx)); p.z = Math.max(-4.65, Math.min(-2.6, p.z + dz))
        p.walking = Math.hypot(p.x - previousX, p.z - previousZ) > .001
        if (p.walking) p.angle = Math.atan2(member.dx, member.dz)
        continue
      }
      if (p.zone || now - member.lastInput > 600) { p.walking = false; continue }
      const dx = member.dx * Math.min(dt, .1) * 3.1, dz = member.dz * Math.min(dt, .1) * 3.1
      const valid = (x: number, z: number) => x > -8.1 && x < 8.1 && z > -6 && z < 6.1
        && !(x > -7.9 && x < -2 && z < -1.25)
        && !(x > 1.8 && x < 7.5 && z < -1.25)
        && !(x < -4.3 && x > -7.3 && z > 2.25 && z < 4.35)
        && !(x > 2.5 && x < 7.3 && z > 2.35 && z < 4.7)
        && Math.hypot(x, z - BATH_ZONES.fountain.seat.z) > 2
      if (valid(p.x + dx, p.z)) p.x += dx
      if (valid(p.x, p.z + dz)) p.z += dz
      p.walking = Math.hypot(dx, dz) > .001
      if (p.walking) p.angle = Math.atan2(member.dx, member.dz)
    }
  }
  snapshot() { return Array.from(this.members.values(), member => ({ ...member.player, avatar: { ...member.player.avatar } })) }
  leave(id: string) { this.members.delete(id) }
}
