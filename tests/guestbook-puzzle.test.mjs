import assert from 'node:assert/strict'
import test from 'node:test'
import { allocatePuzzlePositions, puzzleColumns, puzzlePathAt, puzzleRoomSize, puzzleSlots } from '../src/guestbook-puzzle.ts'

test('new messages, older pages and reordered refreshes leave existing pieces in place', () => {
  const originalIds = Array.from({ length: 24 }, (_, index) => `entry-${index}`)
  const first = allocatePuzzlePositions(originalIds, new Map())
  const updatedIds = ['new', ...originalIds, 'older-1', 'older-2']
  const updated = allocatePuzzlePositions(updatedIds, first)
  for (const id of originalIds) assert.equal(updated.get(id), first.get(id))
  assert.equal(updated.get('new'), 24)
  assert.deepEqual(allocatePuzzlePositions([...updatedIds].reverse(), updated), updated)
  assert.equal(first.size, 24, 'the previous layout is not mutated')
})

test('deleted slots can be filled and duplicate events never create duplicate pieces', () => {
  const first = allocatePuzzlePositions(['a', 'b', 'c'], new Map())
  const updated = allocatePuzzlePositions(['c', 'new', 'a', 'new'], first)
  assert.equal(updated.has('b'), false)
  assert.equal(updated.get('new'), first.get('b'))
  assert.equal(updated.get('a'), first.get('a'))
  assert.equal(updated.get('c'), first.get('c'))
  assert.equal(updated.size, 3)
  assert.equal(new Set(updated.values()).size, 3)
  assert.equal(allocatePuzzlePositions([], updated).size, 0)
})

test('all pieces remain reachable across gallery wall boundaries', () => {
  assert.equal(puzzleRoomSize, 32)
  assert.equal(new Set(puzzleSlots).size, puzzleRoomSize)
  for (const count of [0, 1, 24, 32, 33, 48, 65]) {
    const ids = Array.from({ length: count }, (_, index) => `piece-${index}`)
    const positions = allocatePuzzlePositions(ids, new Map())
    const addresses = [...positions.values()].map(position => {
      const cell = puzzleSlots[position % puzzleRoomSize]
      assert.ok(cell >= 0 && cell < 36)
      return `${Math.floor(position / puzzleRoomSize)}:${cell}`
    })
    assert.equal(new Set(addresses).size, count)
  }
})

// Parse cubic control points into wall coordinates. Reversing a neighbouring
// edge must produce the very same curve, including every control point.
function edges(cell) {
  const commands = [...puzzlePathAt(cell).matchAll(/([MLC])([^MLCZ]+)/g)]
  const offset = [cell % puzzleColumns * 100, Math.floor(cell / puzzleColumns) * 100]
  const points = commands.map(([, command, raw]) => {
    const values = raw.trim().split(/\s+/).map(Number)
    const pairs = []
    for (let i = 0; i < values.length; i += 2) pairs.push([values[i] + offset[0], values[i + 1] + offset[1]])
    return { command, pairs }
  })
  const result = []
  for (let side = 0; side < 4; side++) {
    const start = side === 0 ? points[0].pairs[0] : points[side * 5].pairs.at(-1)
    result.push([start, ...points.slice(1 + side * 5, 6 + side * 5).flatMap(({ pairs }) => pairs)])
  }
  return result
}

test('each adjacent puzzle shares the exact same horizontal and vertical seam', () => {
  for (let cell = 0; cell < 36; cell++) {
    const shape = edges(cell)
    if (cell % puzzleColumns < puzzleColumns - 1) assert.deepEqual(shape[1], edges(cell + 1)[3].reverse())
    if (cell + puzzleColumns < 36) assert.deepEqual(shape[2], edges(cell + puzzleColumns)[0].reverse())
  }
})
