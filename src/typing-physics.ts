export type FallingLetter = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; halfWidth: number; halfHeight: number; text: string; color: string }
export function timeToHeight(y: number, vy: number, gravity: number, target: number): number {
  if (y >= target) return 0
  return (-vy + Math.sqrt(vy * vy + 2 * gravity * (target - y))) / gravity
}
export function circleHitsLetter(x: number, y: number, radius: number, letter: Pick<FallingLetter, 'x' | 'y' | 'angle' | 'halfWidth' | 'halfHeight'>) {
  const dx = x - letter.x, dy = y - letter.y, cos = Math.cos(letter.angle), sin = Math.sin(letter.angle)
  const localX = dx * cos + dy * sin, localY = -dx * sin + dy * cos
  const nearX = Math.max(-letter.halfWidth, Math.min(letter.halfWidth, localX))
  const nearY = Math.max(-letter.halfHeight, Math.min(letter.halfHeight, localY))
  return (localX - nearX) ** 2 + (localY - nearY) ** 2 <= radius ** 2
}
export function escapeTarget(personX: number, width: number, letter: Pick<FallingLetter, 'x' | 'halfWidth' | 'halfHeight'>) {
  const clearance = Math.hypot(letter.halfWidth, letter.halfHeight) + 30
  const left = Math.max(24, letter.x - clearance), right = Math.min(width - 24, letter.x + clearance)
  const score = (candidate: number) => Math.abs(candidate - personX) + Math.max(0, clearance - Math.abs(candidate - letter.x)) * 100
  return score(left) <= score(right) ? left : right
}
export function dodgeTarget(x: number, width: number, ground: number, letters: FallingLetter[], gravity: number, maxSpeed: number) {
  const threats = letters.map(letter => {
    const t = timeToHeight(letter.y, letter.vy, gravity, ground - 65)
    const reach = Math.hypot(letter.halfWidth, letter.halfHeight)
    return { x: Math.max(reach, Math.min(width - reach, letter.x + letter.vx * t)), t, reach, below: letter.y - reach > ground }
  }).filter(threat => !threat.below && threat.t < 1.8)
  if (!threats.length) return x
  let best = x, bestRisk = Infinity
  const candidates = [x]
  for (let c = 28; c <= width - 28; c += 20) candidates.push(c)
  for (const candidate of candidates) {
    const travel = Math.abs(candidate - x)
    if (travel > maxSpeed * 1.1) continue
    let risk = travel * .006
    for (const threat of threats) {
      const reachableX = x + Math.sign(candidate - x) * Math.min(travel, maxSpeed * Math.max(0, threat.t - .09))
      const clearance = Math.abs(reachableX - threat.x), dangerWidth = threat.reach + 23
      risk += Math.exp(-((clearance / dangerWidth) ** 2) * 2) * 11 / (.18 + threat.t) ** 2
    }
    if (risk < bestRisk) { best = candidate; bestRisk = risk }
  }
  return best
}
