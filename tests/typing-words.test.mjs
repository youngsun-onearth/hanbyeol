import test from 'node:test'
import assert from 'node:assert/strict'
import { inputTokens, analyzeWordInput, createKoreanWordDeck, koreanWords } from '../src/typing-words.ts'

test('English input highlights only the matching prefix, with no Enter required', () => {
  assert.deepEqual(analyzeWordInput('bloom', 'blo'), { matched: 3, valid: true, complete: false })
  assert.deepEqual(analyzeWordInput('bloom', 'BLOOM'), { matched: 5, valid: true, complete: true })
  assert.equal(analyzeWordInput('bloom', 'block').complete, false)
  assert.equal(analyzeWordInput('bloom', 'x').valid, false)
})
test('Korean syllables expose consonant and vowel progress during IME composition', () => {
  assert.deepEqual(inputTokens('가방'), [...'ㄱㅏㅂㅏㅇ'])
  for (const text of ['ㄱ', '가', '갑', '가바', '가방']) assert.equal(analyzeWordInput('가방', text).valid, true, text)
  assert.equal(analyzeWordInput('가방', '가바').complete, false)
  assert.equal(analyzeWordInput('가방', '가방').complete, true)
})
test('compound vowels and final consonants accept their partial components', () => {
  assert.deepEqual(inputTokens('과'), [...'ㄱㅗㅏ'])
  assert.equal(analyzeWordInput('과', '고').valid, true)
  assert.deepEqual(inputTokens('읽'), [...'ㅇㅣㄹㄱ'])
  assert.equal(analyzeWordInput('읽', '일').valid, true)
  assert.equal(analyzeWordInput('읽', '읽').complete, true)
})
test('decomposed Unicode normalizes correctly and loose jamo do not submit a whole word', () => {
  assert.equal(analyzeWordInput('가을', '가을'.normalize('NFD')).complete, true)
  assert.equal(analyzeWordInput('가을', 'ㄱㅏㅇㅡㄹ').complete, false)
  assert.equal(analyzeWordInput('가을', '가으').complete, false)
})
test('unrelated or excess input never completes the target word', () => {
  for (const text of ['다른말', '가방a', '가방 ', '가뱅']) assert.equal(analyzeWordInput('가방', text).complete, false)
})
test('a full round contains only unique Korean words of one to five syllables', () => {
  const deck = createKoreanWordDeck(() => .37), seen = new Set(), lengths = new Set()
  let word
  while ((word = deck.next()) !== null) {
    assert.ok(koreanWords.includes(word))
    assert.match(word, /^[가-힣]{1,5}$/)
    assert.equal(seen.has(word), false, `repeated word: ${word}`)
    seen.add(word); lengths.add(word.length)
  }
  assert.equal(seen.size, new Set(koreanWords).size)
  assert.deepEqual([...lengths].sort(), [1, 2, 3, 4, 5])
  assert.equal(deck.remaining, 0)
  assert.equal(deck.next(), null)
})
test('a new round resets the deck and shuffles its order', () => {
  const first = createKoreanWordDeck(() => 0), second = createKoreanWordDeck(() => .99)
  assert.equal(first.remaining, second.remaining)
  assert.notEqual(first.next(), second.next())
})
