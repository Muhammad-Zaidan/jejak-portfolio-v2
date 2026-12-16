import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeSite as merge } from '../src/lib/site.ts'
import { dict, site } from '../src/lib/i18n.ts'

const mergeSite = (data, lang) => merge(data, lang, dict[lang], site)

test('empty settings fall back to the built-in copy', () => {
  const s = mergeSite({}, 'id')
  assert.equal(s.home.line, dict.id.home.line)
  assert.deepEqual(s.home.steps, dict.id.home.steps)
  assert.equal(s.accent, '')
})

test('filled fields win, blank ones do not, per language', () => {
  const s = mergeSite({ name: 'Zaidan', email: ' ', id: { line: 'Baris baru', whyText: '' } }, 'id')
  assert.equal(s.name, 'Zaidan')
  assert.notEqual(s.email, ' ')
  assert.equal(s.home.line, 'Baris baru')
  assert.equal(s.home.whyText, dict.id.home.whyText)
  assert.equal(mergeSite({ id: { line: 'Baris baru' } }, 'en').home.line, dict.en.home.line)
})

test('steps need all five, accent must be a hex colour', () => {
  assert.deepEqual(mergeSite({ id: { steps: ['a', 'b', ''] } }, 'id').home.steps, dict.id.home.steps)
  assert.deepEqual(mergeSite({ id: { steps: ['a', 'b', 'c', 'd', 'e'] } }, 'id').home.steps, ['a', 'b', 'c', 'd', 'e'])
  assert.equal(mergeSite({ accent: 'red;}' }, 'id').accent, '')
  assert.equal(mergeSite({ accent: '#ff3b30' }, 'id').accent, '#ff3b30')
})

test('live sites: nothing saved means defaults, saved rows are cleaned', async () => {
  const { cleanLive } = await import('../src/lib/site.ts')
  assert.equal(mergeSite({}, 'id').live, null)
  assert.deepEqual(mergeSite({ live: [] }, 'id').live, [])
  const [a, ...rest] = cleanLive([
    { name: ' SiVi ', url: 'https://sivi-eta.vercel.app', icon: 'javascript:alert(1)', tag: { id: 'CV' } },
    { name: 'No url', url: 'ftp://x' },
    { name: '', url: 'https://x.dev' },
  ])
  // a bad address is dropped but the row stays as "not online yet"; a row with no name goes
  assert.deepEqual(rest.map((r) => [r.name, r.url]), [['No url', '']])
  assert.equal(a.name, 'SiVi')
  assert.equal(a.icon, '')
  assert.deepEqual(a.tag, { id: 'CV', en: '' })
  assert.equal(cleanLive([{ name: 'A', url: 'https://a.dev', icon: '/live/a.svg' }])[0].icon, '/live/a.svg')
})

test('live rows without an address are kept for the admin but hidden until the defaults give one', async () => {
  const { cleanLive, onlineLive } = await import('../src/lib/site.ts')
  const saved = cleanLive([
    { name: 'A', url: 'https://a.app', icon: '', tag: {}, desc: {} },
    { name: 'Soon', url: '', icon: '', repo: 'https://github.com/x/soon', tag: {}, desc: {} },
    { name: 'Gone', url: 'javascript:alert(1)', icon: '', repo: 'https://evil.example/x', tag: {}, desc: {} },
  ])
  assert.deepEqual(saved.map((r) => r.name), ['A', 'Soon', 'Gone'])
  assert.equal(saved[1].repo, 'https://github.com/x/soon')
  assert.equal(saved[2].url, '')
  assert.equal(saved[2].repo, undefined)
  const blankDefaults = [{ name: 'Soon', url: '', icon: '', tag: { id: '', en: '' }, desc: { id: '', en: '' } }]
  assert.deepEqual(onlineLive(saved, blankDefaults).map((r) => r.name), ['A'])
  const liveDefaults = [{ ...blankDefaults[0], url: 'https://soon.app' }]
  assert.deepEqual(onlineLive(saved, liveDefaults).map((r) => r.url), ['https://a.app', 'https://soon.app'])
  assert.deepEqual(onlineLive(null, liveDefaults).map((r) => r.name), ['Soon'])
})
