// To-do dates: when a repeating task comes back, and which heading an open one sits under. Pure, so it is tested.
export type Repeat = 'day' | 'week' | 'month' | 'year'
export type Task = {
  id: string; title: string; note: string; due: string | null; at: string | null; repeat: Repeat | null; starts: string | null
  done_at: string | null; entry_id: string | null
}

export const repeatLabel: Record<Repeat, string> = { day: 'tiap hari', week: 'tiap minggu', month: 'tiap bulan', year: 'tiap tahun' }

const iso = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (day: string, n: number) => iso(new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5))
/** `n` months on, on the same day of the month or its last day if shorter. */
export function addMonths(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m + n, 0))
  return iso(new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d, last.getUTCDate()))))
}

/** The next date after both `due` and `today`, counted from `starts` so the 31st stays the 31st. */
export function nextRepeat(starts: string, repeat: Repeat, due: string, today: string) {
  const after = due > today ? due : today
  const step = (k: number) => (repeat === 'day' ? addDays(starts, k) : repeat === 'week' ? addDays(starts, 7 * k) : addMonths(starts, repeat === 'month' ? k : 12 * k))
  let k = 1
  while (step(k) <= after) k++
  return step(k)
}

export const groupNames = ['Terlambat', 'Hari ini', 'Besok', '7 hari ke depan', 'Nanti', 'Tanpa tanggal'] as const
export function groupOf(due: string | null, today: string): (typeof groupNames)[number] {
  if (!due) return 'Tanpa tanggal'
  if (due < today) return 'Terlambat'
  if (due === today) return 'Hari ini'
  if (due === addDays(today, 1)) return 'Besok'
  return due <= addDays(today, 7) ? '7 hari ke depan' : 'Nanti'
}

/** "hari ini", "besok", "Sen, 21 Des": a day the way it is said. */
export function dayLabel(day: string, today: string) {
  if (day === today) return 'hari ini'
  if (day === addDays(today, 1)) return 'besok'
  if (day === addDays(today, -1)) return 'kemarin'
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
}
