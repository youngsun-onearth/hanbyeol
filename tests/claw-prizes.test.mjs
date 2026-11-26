import test from 'node:test'
import assert from 'node:assert/strict'
import { createToyPile, PrizeBook } from '../src/claw-prizes.ts'

test('the cabinet contains a dense, reproducible pile with diverse kinds and poses', () => {
  const pile = createToyPile()
  assert.ok(pile.length >= 80)
  assert.deepEqual(pile, createToyPile())
  assert.equal(new Set(pile.map(toy => toy.id)).size, pile.length)
  assert.equal(new Set(pile.map(toy => toy.kind)).size, 8)
  assert.equal(new Set(pile.map(toy => toy.color)).size, 8)
  assert.ok(Math.max(...pile.map(toy => toy.y)) > 3.5)
  assert.ok(pile.some(toy => toy.rx > 1) && pile.some(toy => toy.rx < -1))
  assert.ok(pile.every(toy => !(toy.x < -.65 && toy.z > .4)))
})
test('a delivered doll is recorded exactly once per machine session', () => {
  const book = new PrizeBook(), pile = createToyPile()
  assert.ok(book.claim(pile[0]))
  assert.equal(book.claim(pile[0]), null)
  assert.ok(book.claim(pile[1]))
  assert.equal(book.entries.length, 2)
  assert.notEqual(book.entries[0].key, book.entries[1].key)
})
test('the collection preserves saved designs and allows a fresh session to win new dolls', () => {
  const previous = new PrizeBook(), toy = createToyPile()[0]
  previous.claim(toy)
  const restored = new PrizeBook(JSON.parse(JSON.stringify(previous.entries)))
  assert.equal(restored.entries[0].name, toy.name)
  assert.ok(restored.claim(toy))
  assert.equal(restored.entries.length, 2)
})
