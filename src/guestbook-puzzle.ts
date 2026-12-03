export const puzzleColumns = 9

// An irregular outer silhouette, filled from the middle outwards.
export const puzzleSlots = Array.from({ length: 36 }, (_, cell) => cell)
  .filter(cell => ![0, 8, 27, 35].includes(cell))
  .sort((a, b) => {
    const distance = (cell: number) => Math.abs(cell % puzzleColumns - 4) + Math.abs(Math.floor(cell / puzzleColumns) - 1.5) * 1.6
    return distance(a) - distance(b) || a - b
  })

export const puzzleRoomSize = puzzleSlots.length

// New messages occupy free slots; existing messages never shuffle on INSERT,
// pagination or a refresh. Deleted slots can be reused without duplicates.
export function allocatePuzzlePositions(ids: string[], previous: ReadonlyMap<string, number>) {
  const active = new Set(ids)
  const next = new Map([...previous].filter(([id]) => active.has(id)))
  const occupied = new Set(next.values())
  let free = 0
  for (const id of ids) {
    if (next.has(id)) continue
    while (occupied.has(free)) free++
    next.set(id, free)
    occupied.add(free)
  }
  return next
}

export function puzzlePathAt(cell: number) {
  const column = cell % puzzleColumns, row = Math.floor(cell / puzzleColumns)
  const polarity = (x: number, y: number, axis: number) => (x * 17 + y * 31 + axis * 7) % 5 < 2 ? -1 : 1
  const edge = (x: number, y: number, dx: number, dy: number, sign: number) => {
    const point = (along: number, across: number) => `${x + dx * along - dy * across * sign} ${y + dy * along + dx * across * sign}`
    return `L${point(35, 0)} C${point(42, 0)} ${point(42, 3)} ${point(38, 8)} C${point(25, 25)} ${point(75, 25)} ${point(62, 8)} C${point(58, 3)} ${point(58, 0)} ${point(65, 0)} L${point(100, 0)}`
  }
  // The sign reverses on the shared edge of the neighbouring piece. Its cubic
  // control points are symmetric, so both paths describe exactly the same seam.
  return 'M0 0 '
    + edge(0, 0, 1, 0, polarity(column, row, 0))
    + edge(100, 0, 0, 1, polarity(column + 1, row, 1))
    + edge(100, 100, -1, 0, -polarity(column, row + 1, 0))
    + edge(0, 100, 0, -1, -polarity(column, row, 1)) + ' Z'
}
