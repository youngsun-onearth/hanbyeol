export type ToyKind = 'bear' | 'bunny' | 'cat' | 'frog' | 'duck' | 'octopus' | 'heart' | 'star'
export type ToySpec = { id: number; kind: ToyKind; color: string; name: string; x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number }
export type PrizeRecord = { key: number; toyId: number; kind: ToyKind; color: string; name: string }
export const toyNames: Record<ToyKind, string> = { bear: '곰', bunny: '토끼', cat: '고양이', frog: '개구리', duck: '오리', octopus: '문어', heart: '하트', star: '별' }
export const toyColors = ['#ff208c', '#8538f4', '#ffd21a', '#68d52e', '#00bedb', '#ff7a22', '#ef3353', '#316aff']
const colorNames = ['핑크', '퍼플', '레몬', '라임', '민트', '오렌지', '레드', '블루']
export function createToyPile() {
  let seed = 73013
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const kinds = Object.keys(toyNames) as ToyKind[], specs: ToySpec[] = []
  for (let layer = 0; layer < 4; layer++) for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
    const x = -1.62 + col * .64 + (random() - .5) * .15, z = -.99 + row * .65 + (random() - .5) * .13
    if (x < -.65 && z > .4) continue
    const id = specs.length, kind = kinds[(id * 5 + layer) % kinds.length]!, colorIndex = (id * 3 + layer * 2) % toyColors.length
    const pose = id % 5
    const rx = pose === 0 ? -.3 - random() * .5 : pose === 1 ? -1.25 - random() * .25 : pose === 2 ? 1.1 + random() * .4 : -.7 - random() * .6
    const rz = (random() - .5) * (pose === 3 ? 2.7 : 1.3)
    specs.push({ id, kind, color: toyColors[colorIndex]!, name: `${colorNames[colorIndex]} ${toyNames[kind]}`, x, y: 2.07 + layer * .49 + (random() - .5) * .1, z, rx, ry: random() * Math.PI * 2, rz, scale: .91 + random() * .14 })
  }
  return specs
}
export class PrizeBook {
  entries: PrizeRecord[]
  private claimed = new Set<number>()
  constructor(saved: PrizeRecord[] = []) {
    this.entries = saved.filter(entry => entry && Number.isFinite(entry.key) && entry.kind in toyNames && /^#[a-f\d]{6}$/i.test(entry.color) && typeof entry.name === 'string').map(entry => ({ ...entry }))
  }
  claim(toy: ToySpec): PrizeRecord | null {
    if (this.claimed.has(toy.id)) return null
    this.claimed.add(toy.id)
    const key = this.entries.reduce((max, entry) => Math.max(max, entry.key), 0) + 1
    const entry = { key, toyId: toy.id, kind: toy.kind, color: toy.color, name: toy.name }
    this.entries.push(entry)
    return entry
  }
}
