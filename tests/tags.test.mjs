import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggestTags, tagSlug } from '../src/lib/tags.ts'

test('tagSlug joins spellings of one tag', () => {
  assert.equal(tagSlug('ESP32'), tagSlug('esp32'))
  assert.equal(tagSlug('Power  Supply'), 'power-supply')
  assert.equal(tagSlug('Café'), 'cafe')
})

test('suggestTags: known tags the text mentions, then repeated technical words', () => {
  const text = '<p>Membuat PCB dengan KiCad untuk STM32. KiCad lalu dicetak, STM32 diprogram lewat SWD.</p>'
  const got = suggestTags(text, ['kicad', 'Rust', 'PCB'], [])
  assert.deepEqual(got.slice(0, 2), ['kicad', 'PCB']) // known first, in known's own spelling
  assert.ok(got.includes('STM32'))
  assert.ok(!got.includes('SWD')) // said once only
  assert.ok(!got.includes('Rust'))
  assert.ok(!suggestTags(text, ['kicad'], ['KiCad']).includes('kicad')) // already chosen
})
