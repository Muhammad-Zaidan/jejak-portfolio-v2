// One box for everything: reads a line like "bayar kos besok 500rb" or "kopi 25rb cash" and says what it is.
// Pure and shared: the browser shows the reading while typing, the server saves the same one.
import { addDays, addMonths, dayLabel, repeatLabel, type Repeat } from './tasks.ts'

export type Kind = 'task' | 'expense' | 'income' | 'note' | 'idea'
export type Capture = { kind: Kind; title: string; rest: string; amount: number | null; due: string | null; at: string | null; repeat: Repeat | null; account: string | null }
export const kindLabel: Record<Kind, string> = { task: 'Tugas', expense: 'Pengeluaran', income: 'Pemasukan', note: 'Catatan', idea: 'Ide' }

const DAYS = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des']
const MONTH = '(jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|juni?|juli?|agu(?:stus)?|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)'
const DAY = "(senin|selasa|rabu|kamis|jum'?at|sabtu|minggu)"
const PART = '(?:\\s+(pagi|siang|sore|malam))?'
const PARTS: Record<string, string> = { pagi: '07:00', siang: '12:00', sore: '16:00', malam: '19:00' }
const partOf = (word?: string) => PARTS[word?.toLowerCase() ?? ''] ?? null
const TASK = /^(beli|bayar|kirim|hubungi|telepon|telpon|cek|kerjakan|kerjain|buat|bikin|ambil|antar|ingat|ingatkan|jangan lupa|daftar|revisi|selesaikan|selesaiin|perbaiki|benerin|urus|tanya|tanyakan|balas|siapkan|siapin|kumpulkan|kumpul|cari|pesan|booking|ganti|servis|bersihkan|cuci|jemput|temui|meeting|rapat|ketemu|minta|print|cetak|upload|submit|update|follow ?up)\b/i
const INCOME = /^(gaji|upah|terima|dapat|dapet|masuk|dibayar|refund|bonus|pemasukan|transferan)\b/i
const PREFIX: [RegExp, Kind][] = [
  [/^(tugas|todo|to-do)\s*:\s*/i, 'task'],
  [/^ide\s*:\s*/i, 'idea'],
  [/^(catatan|note)\s*:\s*/i, 'note'],
  [/^(keluar|pengeluaran)\s*:\s*/i, 'expense'],
  [/^pemasukan\s*:\s*/i, 'income'],
]

const two = (n: number) => String(n).padStart(2, '0')
/** YYYY-MM-DD, or null for a day that does not exist. */
const realDay = (y: number, m: number, d: number) => {
  const x = new Date(Date.UTC(y, m - 1, d))
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null
}
/** The first such weekday after `today`. */
const weekday = (today: string, name: string) => {
  const want = DAYS.indexOf(name.toLowerCase().replace("'", ''))
  return addDays(today, (want - new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7 || 7)
}

/** "25rb", "1,5jt", "Rp 25.000", "25000" → whole rupiah. */
function money(num: string, unit = '') {
  const scale = /^(rb|ribu|k)$/i.test(unit) ? 1e3 : /^(jt|juta)$/i.test(unit) ? 1e6 : 1
  const n = /^\d{1,3}(\.\d{3})+$/.test(num) ? num.replace(/\./g, '') : scale > 1 ? num.replace(',', '.') : num.replace(/\./g, '').replace(/,.*/, '')
  return Math.round(Number(n) * scale)
}

export function parseCapture(text: string, { today, now = '00:00', accounts = [], force }: { today: string; now?: string; accounts?: string[]; force?: Kind }): Capture {
  const [first = '', ...more] = text.trim().split('\n')
  const rest = more.join('\n').trim()
  let t = first.trim()
  for (const [re, kind] of PREFIX)
    if (!force && re.test(t)) {
      force = kind
      t = t.replace(re, '')
    }
  const spoken = t
  /** Cuts the first match out of the line. */
  const take = (re: RegExp) => {
    const m = t.match(re)
    if (m) t = t.replace(m[0], ' ')
    return m
  }

  let due: string | null = null
  let at: string | null = null
  let repeat: Repeat | null = null
  let soft: 'month' | 'year' | null = null // a date given without its month or year: a to-do means the coming one
  let m: RegExpMatchArray | null

  // "tiap senin", "tiap hari minggu"; a bare "tiap minggu" is every week from today
  if ((m = take(new RegExp(`\\b(?:tiap|setiap)\\s+(?:hari\\s+)?${DAY}\\b${PART}`, 'i')))) {
    repeat = 'week'
    due = /^minggu$/i.test(m[1]) && !/hari/i.test(m[0]) ? today : weekday(today, m[1])
    at = partOf(m[2])
  } else if ((m = take(/\b(?:tiap|setiap)\s+(?:bulan\s+)?(?:tanggal|tgl)\s*(\d{1,2})\b/i))) {
    const d = Math.min(31, Math.max(1, +m[1]))
    repeat = 'month'
    // the first month from this one on that has the day
    for (let k = 0; !due; k++) {
      const month = addMonths(`${today.slice(0, 8)}01`, k)
      const day = realDay(+month.slice(0, 4), +month.slice(5, 7), d)
      if (day && day >= today) due = day
    }
  } else if ((m = take(/\b(?:tiap|setiap)\s+(hari|pagi|siang|sore|malam|bulan|tahun)\b/i))) {
    const w = m[1].toLowerCase()
    repeat = w === 'bulan' ? 'month' : w === 'tahun' ? 'year' : 'day'
    due = today
    at = partOf(w)
  } else if ((m = take(new RegExp(`\\b(?:besok\\s+)?lusa\\b${PART}`, 'i')))) {
    due = addDays(today, 2)
    at = partOf(m[1])
  } else if ((m = take(new RegExp(`\\bbesok\\b${PART}`, 'i')))) {
    due = addDays(today, 1)
    at = partOf(m[1])
  } else if (take(/\bkemarin\b/i)) due = addDays(today, -1)
  else if ((m = take(/\b(?:hari ini|(?:nanti\s+)?(pagi|siang|sore|malam)\s+ini|nanti\s+(siang|sore|malam))\b/i))) {
    due = today
    at = partOf(m[1] ?? m[2])
  } else if ((m = take(/\b(\d{1,3})\s+(hari|minggu|bulan)\s+lagi\b/i))) due = /bulan/i.test(m[2]) ? addMonths(today, +m[1]) : addDays(today, +m[1] * (/minggu/i.test(m[2]) ? 7 : 1))
  else if (take(/\bminggu depan\b/i)) due = addDays(today, 7)
  else if (take(/\bbulan depan\b/i)) due = addMonths(today, 1)
  else if (take(/\bminggu ini\b/i)) due = weekday(today, 'minggu')
  else if ((m = t.match(new RegExp(`\\b(?:(?:tanggal|tgl)\\s*)?(\\d{1,2})\\s+${MONTH}(?:\\s+(20\\d{2}))?\\b`, 'i')))) {
    due = realDay(+(m[3] ?? today.slice(0, 4)), MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1])
    if (due && !m[3]) soft = 'year'
    if (due) t = t.replace(m[0], ' ')
  } else if ((m = t.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?(?![\d/])/))) {
    due = realDay(+(m[3] ?? today.slice(0, 4)), +m[2], +m[1])
    if (due && !m[3]) soft = 'year'
    if (due) t = t.replace(m[0], ' ')
  } else if ((m = t.match(/\b(?:tanggal|tgl)\s*(\d{1,2})\b/i))) {
    due = realDay(+today.slice(0, 4), +today.slice(5, 7), +m[1])
    if (due) {
      soft = 'month'
      t = t.replace(m[0], ' ')
    }
  } else if ((m = take(new RegExp(`\\b(?:hari\\s+)?${DAY}\\b(?:\\s+depan)?${PART}`, 'i')))) {
    due = weekday(today, m[1])
    at = partOf(m[2])
  }

  // "jam 9", "pukul 14.30", "jam 7 malam", "09:30"
  if ((m = t.match(/\b(?:jam|pukul|pkl)\s*(\d{1,2})(?:[.:](\d{2}))?(?:\s*(pagi|siang|sore|malam))?\b/i) ?? t.match(/\b(\d{1,2}):(\d{2})\b/))) {
    let h = +m[1]
    const min = +(m[2] ?? 0)
    const part = m[3]?.toLowerCase()
    if (part === 'malam' && h === 12) h = 0
    else if (h < 12 && (part === 'malam' || part === 'sore' || (part === 'siang' && h < 5))) h += 12
    if (h < 24 && min < 60) {
      t = t.replace(m[0], ' ')
      at = `${two(h)}:${two(min)}`
      if (part === 'malam' && h === 0) due = addDays(due ?? today, 1) // midnight belongs to the day after that evening
      due ??= at > now ? today : addDays(today, 1) // an hour with no day: the next time the clock shows it
    }
  }

  const beforeMoney = t
  let amount: number | null = null
  m = take(/\brp\.?\s*(\d[\d.]*(?:,\d+)?)\s*(rb|ribu|k|jt|juta)?\b/i) ?? take(/\b(\d[\d.]*(?:,\d+)?)\s*(rb|ribu|k|jt|juta)\b/i) ?? take(/\b(\d{1,3}(?:\.\d{3})+)\b/) ?? take(/(?<![\d+-])\b([1-9]\d{3,8})\b(?![\d-])/)
  if (m) amount = money(m[1], m[2]) || null

  const kind: Kind =
    force ??
    ((due && due > today) || at || repeat ? 'task'
    : amount && !rest ? (INCOME.test(spoken) ? 'income' : 'expense')
    : due || TASK.test(spoken) ? 'task'
    : 'note')
  if (kind === 'note' || kind === 'idea') return { kind, title: spoken.slice(0, 200), rest, amount: null, due: null, at: null, repeat: null, account: null }

  const isMoney = kind === 'expense' || kind === 'income'
  if (!isMoney) {
    t = beforeMoney // "bayar kos 500rb" keeps its amount in the to-do
    if (due && due < today && soft) due = addMonths(due, soft === 'year' ? 12 : 1)
  }
  let account: string | null = null
  if (isMoney)
    for (const name of accounts) {
      const hit = t.match(new RegExp(`(?:\\b(?:pakai|pake|via|lewat|dari|ke)\\s+)?(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu'))
      if (!hit) continue
      account = name
      t = t.replace(hit[0], ' ')
      break
    }

  t = t.replace(/\s+/g, ' ').replace(/(?:^|\s)(?:pada|di|tanggal|tgl|sebesar|seharga|hari)\s*$/i, '').replace(/^[\s,.-]+|[\s,-]+$/g, '')
  const title = (t || (isMoney ? kindLabel[kind] : spoken)).slice(0, 200)
  return {
    kind, rest, account,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    amount: isMoney ? amount : null,
    due: isMoney && due && due > today ? today : due, // money is recorded when it has moved
    at: isMoney ? null : at,
    repeat: isMoney ? null : repeat,
  }
}

/** One line saying how the text was read, shown before it is saved. */
export function describe(c: Capture, today: string) {
  const bits: string[] = [kindLabel[c.kind]]
  if (c.amount) bits.push(`Rp ${c.amount.toLocaleString('id-ID')}`)
  bits.push(c.title)
  if (c.due && !(c.amount && c.due === today)) bits.push(dayLabel(c.due, today) + (c.at ? ` ${c.at.replace(':', '.')}` : ''))
  if (c.repeat) bits.push(repeatLabel[c.repeat])
  if (c.account) bits.push(c.account)
  return bits.join(' · ')
}
