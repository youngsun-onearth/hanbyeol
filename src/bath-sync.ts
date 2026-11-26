import type { BathPlayer, BathZone } from './bath-world.ts'

export type BathMotion = [id: string, x: number, z: number, angle: number, walking: boolean, zone: BathZone | null, slot: number, foam: number, flipped: boolean, heat: number, cooling: number]
export interface BathPatch { type: 'patch'; joins: BathPlayer[]; moves: BathMotion[]; leaves: string[] }
const rounded = (value: number) => Math.round(value * 1000) / 1000
const motion = (p: BathPlayer): BathMotion => [p.id, rounded(p.x), rounded(p.z), rounded(p.angle), p.walking, p.zone, p.slot, rounded(p.foam), p.flipped, rounded(p.heat), rounded(p.cooling)]

export class BathReplication {
  private previous = new Map<string, BathMotion>()
  next(players: readonly BathPlayer[]): BathPatch | null {
    const patch: BathPatch = { type: 'patch', joins: [], moves: [], leaves: [] }
    const current = new Map<string, BathMotion>()
    for (const player of players) {
      const state = motion(player), previous = this.previous.get(player.id)
      current.set(player.id, state)
      if (!previous) patch.joins.push({ ...player, avatar: { ...player.avatar } })
      else if (state.some((value, index) => value !== previous[index])) patch.moves.push(state)
    }
    for (const id of this.previous.keys()) if (!current.has(id)) patch.leaves.push(id)
    this.previous = current
    return patch.joins.length || patch.moves.length || patch.leaves.length ? patch : null
  }
}

export function applyBathPatch(players: Map<string, BathPlayer>, patch: BathPatch) {
  for (const id of patch.leaves) players.delete(id)
  for (const player of patch.joins) players.set(player.id, player)
  for (const [id, x, z, angle, walking, zone, slot, foam, flipped, heat, cooling] of patch.moves) {
    const player = players.get(id)
    if (player) Object.assign(player, { x, z, angle, walking, zone, slot, foam, flipped, heat, cooling })
  }
}
