// The job-application portfolio PDF (/pdf/<preset>), set up in /admin/pdf. Pure on purpose, like site.ts, so the
// cleaning and composition rules can be tested directly.
//
// How it is put together, from career-office guides for engineering portfolios (MIT, BU, USU) and what recruiters
// say they skim for: a reviewer spends 30 to 60 seconds a page, so each page carries one thing and leads with it.
// - Cover: name, the role this copy is for, one line of pitch, contacts and a numbered index.
// - Profile: who, experience, education and skills on one page, a CV in brief.
// - Projects: three or four picked for the job, one per page, outcome first; then the role, then problem, approach and
//   result, with a large visual. Picks and order change per application, so each preset keeps its own.
// - Other live apps, as a compact index, and a closing page with contacts.

/** One text in both languages. */
export type Pair = { id: string; en: string }
type Lang = 'id' | 'en'

/** Pages after the cover, in the order a preset lists them. */
export const blockIds = ['profil', 'proyek', 'laman', 'penutup'] as const
export type BlockId = (typeof blockIds)[number]
export const blockNames: Record<BlockId, string> = {
  profil: 'Profil: tentang, pengalaman, pendidikan, keahlian',
  proyek: 'Proyek pilihan, satu per halaman',
  laman: 'Laman live lainnya, ringkas',
  penutup: 'Penutup dan kontak',
}

/** The story of one project for the PDF. key: 'live:<slug>' for a live app, 'entry:<id>' for a project article. */
export type Story = {
  key: string
  role: Pair
  problem: Pair
  approach: Pair
  result: Pair
  stack: string
  year: string
  image: string
}

/** One copy of the PDF, set up for one kind of application. */
export type Preset = {
  slug: string
  name: string
  lang: Lang
  target: string // the role this copy is for: "Automation Engineer", "Magang Embedded"
  pitch: string // one line on the cover; empty uses the home page's opening line
  blocks: BlockId[]
  picks: string[] // story keys, in page order
}

/** CV lines, one item per line, fields split by |. */
export type Profile = { experience: string; education: string; skills: string }

export type PdfData = { presets?: Preset[]; stories?: Story[]; profile?: Partial<Record<Lang, Profile>> }

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const pair = (v: unknown, max: number): Pair => {
  const p = (v ?? {}) as Record<string, unknown>
  return { id: text(p.id, max), en: text(p.en, max) }
}
export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
export const liveKey = (name: string) => `live:${slugify(name) || 'app'}`

const image = (v: unknown) => {
  const u = text(v, 500)
  return /^https:\/\/[^\s"'<>]+$/.test(u) || /^\/[\w./-]+$/.test(u) ? u : ''
}

export function cleanStory(v: unknown): Story | null {
  const o = (v ?? {}) as Record<string, unknown>
  const key = text(o.key, 80)
  if (!/^(live|entry):[\w-]+$/.test(key)) return null
  return {
    key,
    role: pair(o.role, 160),
    problem: pair(o.problem, 320),
    approach: pair(o.approach, 420),
    result: pair(o.result, 320),
    stack: text(o.stack, 160),
    year: text(o.year, 20),
    image: image(o.image),
  }
}

export function cleanPreset(v: unknown): Preset | null {
  const o = (v ?? {}) as Record<string, unknown>
  const name = text(o.name, 60)
  const slug = slugify(text(o.slug, 40) || name)
  if (!slug) return null
  const blocks = Array.isArray(o.blocks) ? o.blocks.filter((b): b is BlockId => (blockIds as readonly unknown[]).includes(b)) : [...blockIds]
  const picks = Array.isArray(o.picks) ? o.picks.map((p) => text(p, 80)).filter((p) => /^(live|entry):[\w-]+$/.test(p)) : []
  return {
    slug,
    name: name || slug,
    lang: o.lang === 'en' ? 'en' : 'id',
    target: text(o.target, 80),
    pitch: text(o.pitch, 200),
    blocks: [...new Set(blocks)],
    picks: [...new Set(picks)].slice(0, 8),
  }
}

const profile = (v: unknown): Profile => {
  const o = (v ?? {}) as Record<string, unknown>
  return { experience: text(o.experience, 2000), education: text(o.education, 1200), skills: text(o.skills, 1600) }
}

/** Saved settings made safe; presets with the same slug keep the first. */
export function cleanPdf(v: unknown): Required<PdfData> {
  const o = (v ?? {}) as Record<string, unknown>
  const presets: Preset[] = []
  for (const p of Array.isArray(o.presets) ? o.presets : []) {
    const c = cleanPreset(p)
    if (c && !presets.some((x) => x.slug === c.slug)) presets.push(c)
  }
  const stories = (Array.isArray(o.stories) ? o.stories : []).map(cleanStory).filter((s): s is Story => s !== null)
  const pr = (o.profile ?? {}) as Record<string, unknown>
  return { presets: presets.slice(0, 12), stories: stories.slice(0, 60), profile: { id: profile(pr.id), en: profile(pr.en) } }
}

/** "a | b | c" lines into rows of fields; blank lines dropped. */
export const rows = (s: string) =>
  s.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((r) => r.some(Boolean))

/** "Group: a, b, c" lines into groups; a line without a colon is a group of its own items. */
export const skillGroups = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(':')
      const items = (i >= 0 ? l.slice(i + 1) : l).split(',').map((x) => x.trim()).filter(Boolean)
      return { group: i >= 0 ? l.slice(0, i).trim() : '', items }
    })
    .filter((g) => g.items.length)

/** A text in the preset's language, falling back to the other. */
export const say = (p: Pair, lang: Lang) => p[lang] || p[lang === 'id' ? 'en' : 'id']

// ── Built-in starting point ─────────────────────────────────────────────
// Stories written only from what each app's own description already says; the owner adds role, stack, year and
// numbers in /admin/pdf.

const P = (id: string, en: string): Pair => ({ id, en })
const blank: Pair = { id: '', en: '' }

export const defaultStories: Story[] = [
  {
    key: 'live:laddercircus',
    role: blank,
    problem: P(
      'Belajar ladder PLC biasanya butuh software vendor dan PLC fisik, dua hal yang jarang ada di meja mahasiswa.',
      'Learning PLC ladder logic usually needs vendor software and a physical PLC, two things rarely on a student’s desk.',
    ),
    approach: P(
      'Template siap pakai, editor ladder dan simulator langsung di browser, lalu ekspor ke CX-Programmer, GX Works, atau Machine Expert.',
      'Ready templates, a ladder editor and simulator right in the browser, then export to CX-Programmer, GX Works or Machine Expert.',
    ),
    result: P(
      'Program yang sudah diuji di simulator bisa dibawa ke software PLC sungguhan.',
      'A program tested in the simulator can be carried into real PLC software.',
    ),
    stack: '',
    year: '',
    image: '',
  },
  {
    key: 'live:kendalilab',
    role: blank,
    problem: P(
      'Sistem kendali biasanya diajarkan lewat rumus, jadi efek satu parameter susah dirasakan.',
      'Control systems are usually taught through equations, so the effect of one parameter is hard to feel.',
    ),
    approach: P(
      'Materi bergambar dan kuis pendek, lalu E-Trainer untuk menala PID dan LQR sendiri dan langsung melihat responsnya.',
      'Illustrated lessons and short quizzes, then an E-Trainer to tune PID and LQR yourself and see the response at once.',
    ),
    result: P('Jalan di browser, tanpa memasang software apa pun.', 'Runs in the browser, with nothing to install.'),
    stack: '',
    year: '',
    image: '',
  },
  {
    key: 'live:pid-simulator',
    role: blank,
    problem: P(
      'Menala PID di alat sungguhan makan waktu dan bisa merusak plant kalau salah.',
      'Tuning PID on real hardware takes time and can damage the plant when it goes wrong.',
    ),
    approach: P(
      'Atur Kp, Ki, Kd dan lihat responsnya di tampilan osiloskop, dengan beberapa plant siap pakai dan tombol gangguan.',
      'Set Kp, Ki and Kd and watch the response on a scope view, with ready-made plants and a disturbance button.',
    ),
    result: P('Efek tiap parameter terlihat dalam hitungan detik.', 'The effect of each gain shows within seconds.'),
    stack: '',
    year: '',
    image: '',
  },
  {
    key: 'live:kompak-manual',
    role: blank,
    problem: P(
      'Sistem SCADA pengolahan air limbah perlu panduan yang bisa dipakai operator, bukan hanya dipahami tim pembuatnya.',
      'A wastewater SCADA system needs a guide its operators can use, not one only its builders understand.',
    ),
    approach: P(
      'Buku manual web 10 bab dari tim KOMPAK Polban, bisa dicari, dalam bahasa Indonesia dan Inggris.',
      'A 10-chapter web manual from the KOMPAK Polban team, searchable, in Indonesian and English.',
    ),
    result: P('Bisa dibuka dari mana saja, termasuk dari HP di lapangan.', 'Opens anywhere, including a phone in the field.'),
    stack: '',
    year: '',
    image: '',
  },
  {
    key: 'live:postoko',
    role: blank,
    problem: P(
      'Penjual di Tokopedia dan Shopee harus menyalin foto, harga, dan deskripsi satu per satu kalau mau jualan juga di Instagram.',
      'Sellers on Tokopedia and Shopee copy photos, prices and descriptions one by one when they also want to sell on Instagram.',
    ),
    approach: P(
      'Tempel link toko, data produk diambil otomatis, lalu jadi post dalam tiga ukuran, caption dengan empat gaya bahasa, dan website toko satu file.',
      'Paste the shop link, the product data is fetched for you, then it becomes posts in three sizes, captions in four tones and a one-file shop website.',
    ),
    result: P(
      'Satu link toko jadi bahan promosi siap unggah. Gratis, tanpa daftar, tanpa AI berbayar.',
      'One shop link becomes promotion ready to post. Free, no sign-up, no paid AI.',
    ),
    stack: 'React, Vite, Vercel Functions',
    year: '',
    image: '',
  },
  {
    key: 'live:jejak-undangan',
    role: blank,
    problem: P(
      'Undangan digital biasanya template kaku berbayar, dan daftar tamu serta RSVP tetap diurus di tempat lain.',
      'Digital invitations are usually rigid paid templates, while the guest list and RSVPs are still handled somewhere else.',
    ),
    approach: P(
      'Editor seret dan lepas dengan 19 jenis blok, tautan pribadi per tamu, impor tamu dari Excel, kirim lewat WhatsApp, RSVP, dan QR check-in.',
      'A drag-and-drop editor with 19 block types, a personal link per guest, guest import from Excel, sending by WhatsApp, RSVPs and QR check-in.',
    ),
    result: P(
      'Dari menyusun undangan sampai menyambut tamu di pintu, semua di satu tempat. Gratis dan open source.',
      'From building the invitation to greeting guests at the door, all in one place. Free and open source.',
    ),
    stack: 'Next.js, Puck, Supabase',
    year: '',
    image: '',
  },
  {
    key: 'live:pinsight',
    role: blank,
    problem: P(
      'Orang mengira PIN aman selama angkanya tidak terlihat, padahal gerak jari saja sudah membocorkan banyak.',
      'People assume a PIN is safe as long as the digits stay hidden, yet finger movement alone gives a lot away.',
    ),
    approach: P(
      'Pelacakan tangan dari kamera, homografi ke keypad cetak, lalu mesin geometri dan jaringan saraf kecil yang menebak lima PIN teratas.',
      'Hand tracking from the camera, a homography onto a printed keypad, then a geometric engine and a small neural net that guess the top five PINs.',
    ),
    result: P(
      'Serangannya terlihat nyata, dan mode keypad acak menunjukkan cara menangkalnya. Diuji hanya dengan PIN uji sendiri.',
      'The attack shows up clearly, and the shuffled keypad mode shows how to stop it. Tested only with my own test PIN.',
    ),
    stack: 'React, MediaPipe, JavaScript',
    year: '',
    image: '',
  },
]

export const defaultPreset: Preset = {
  slug: 'umum',
  name: 'Umum',
  lang: 'id',
  target: '',
  pitch: '',
  blocks: [...blockIds],
  // the four that are online today; the rest of defaultStories wait until their sites are live and picked in the admin
  picks: ['live:laddercircus', 'live:kendalilab', 'live:pid-simulator', 'live:kompak-manual'],
}

/** Saved presets, or the built-in one when none are saved. */
export const presetsOf = (d: Required<PdfData>) => (d.presets.length ? d.presets : [defaultPreset])

/** Saved stories over the built-in ones, by key. */
export function storiesOf(d: Required<PdfData>): Map<string, Story> {
  const m = new Map(defaultStories.map((s) => [s.key, s]))
  for (const s of d.stories) m.set(s.key, s)
  return m
}
