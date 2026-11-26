export type SnowPoint = { x: number; y: number }
export type SnowHand = { points: SnowPoint[]; label: string; open: boolean }
export function screenPoint(x: number, y: number, width: number, height: number, cropX: number, cropY: number): SnowPoint {
  return { x: ((.5 - x) / cropX + .5) * width, y: ((y - .5) / cropY + .5) * height }
}
export function openPalm(points: SnowPoint[]) {
  if (points.length < 21) return false
  const wrist = points[0]
  const distance = (p: SnowPoint) => Math.hypot(p.x - wrist.x, p.y - wrist.y)
  let extended = 0
  for (const [tip, joint] of [[8, 6], [12, 10], [16, 14], [20, 18]]) {
    if (distance(points[tip]) > distance(points[joint]) * 1.16) extended++
  }
  return extended === 4 && distance(points[4]) > distance(points[3]) * 1.05
}
export function mouthOpen(points: SnowPoint[], jaw: number) {
  if (points.length < 9) return false
  const gap = Math.hypot(points[4].x - points[5].x, points[4].y - points[5].y)
  const width = Math.hypot(points[6].x - points[7].x, points[6].y - points[7].y)
  return width > 3 && (gap / width > .22 || jaw > .22)
}
