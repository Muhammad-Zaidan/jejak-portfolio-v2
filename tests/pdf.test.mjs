import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanPdf, defaultPreset, liveKey, presetsOf, rows, skillGroups, storiesOf } from '../src/lib/pdf.ts'

test('nothing saved gives the built-in copy with four engineering projects', () => {
  const d = cleanPdf(undefined)
  assert.deepEqual(presetsOf(d), [defaultPreset])
  assert.equal(defaultPreset.picks.length, 4)
  for (const k of defaultPreset.picks) assert.ok(storiesOf(d).has(k))
})

test('live keys match the names on the home page', () => {
  assert.equal(liveKey('PID Simulator'), 'live:pid-simulator')
  assert.equal(liveKey('KOMPAK Manual'), 'live:kompak-manual')
})

test('saved presets are cleaned: slug from name, unknown blocks and bad keys dropped, duplicates kept once', () => {
  const d = cleanPdf({
    presets: [
      { name: 'Otomasi Industri', lang: 'en', blocks: ['proyek', 'nope', 'proyek'], picks: ['live:kendalilab', 'javascript:x', 'live:kendalilab'] },
      { name: 'otomasi industri' },
    ],
  })
  assert.equal(d.presets.length, 1)
  const [p] = d.presets
  assert.equal(p.slug, 'otomasi-industri')
  assert.equal(p.lang, 'en')
  assert.deepEqual(p.blocks, ['proyek'])
  assert.deepEqual(p.picks, ['live:kendalilab'])
})

test('a saved story replaces the built-in one; images must be https or local', () => {
  const d = cleanPdf({ stories: [{ key: 'live:kendalilab', role: { id: 'Sendiri' }, image: 'javascript:alert(1)' }] })
  const s = storiesOf(d).get('live:kendalilab')
  assert.equal(s.role.id, 'Sendiri')
  assert.equal(s.image, '')
  assert.equal(s.problem.id, '')
})

test('CV lines split on | and skills on : and ,', () => {
  assert.deepEqual(rows('A | B | C\n\n D|E '), [['A', 'B', 'C'], ['D', 'E']])
  assert.deepEqual(skillGroups('PLC: ladder, HMI\nC, Python'), [
    { group: 'PLC', items: ['ladder', 'HMI'] },
    { group: '', items: ['C', 'Python'] },
  ])
})

test('the CV profile starts from the resume until a language is saved', async () => {
  const { cleanPdf, defaultProfile, rows } = await import('../src/lib/pdf.ts')
  const d = cleanPdf({})
  assert.equal(d.profile.id.experience, defaultProfile.id.experience)
  assert.ok(rows(d.profile.en.education).length === 2)
  const saved = cleanPdf({ profile: { id: { experience: '', education: '', skills: '' } } })
  assert.equal(saved.profile.id.experience, '')
  assert.equal(saved.profile.en.skills, defaultProfile.en.skills)
  // nothing private on a public page
  assert.doesNotMatch(JSON.stringify(defaultProfile), /@|\+62|GPA|IPK/)
})
