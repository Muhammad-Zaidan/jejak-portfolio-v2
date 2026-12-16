// Google Calendar over plain REST. Google stays the source of truth; nothing is copied to our DB.
import { accessToken } from './google'
import { TZ, type Db } from './owner'

const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'

export type CalEvent = {
  id: string
  summary?: string
  htmlLink: string
  start: { dateTime?: string; date?: string }
  end: { dateTime?: string; date?: string }
}

async function call(db: Db, path: string, init?: RequestInit) {
  const token = await accessToken(db)
  if (!token) return null
  const res = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } })
  if (!res.ok) throw new Error(`Google Calendar ${res.status}: ${await res.text()}`)
  return res.status === 204 ? {} : res.json()
}

/** Events between two YYYY-MM-DD days (inclusive), or null when the calendar is not connected. */
export async function listEvents(db: Db, from: string, to: string): Promise<CalEvent[] | null> {
  const q = new URLSearchParams({
    timeMin: new Date(`${from}T00:00:00+07:00`).toISOString(),
    timeMax: new Date(`${to}T23:59:59+07:00`).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    timeZone: TZ,
    maxResults: '100',
  })
  // shortcut: day bounds use +07:00 (WIB); change if TIMEZONE moves away from Jakarta.
  const data = await call(db, `?${q}`)
  return data ? data.items : null
}

type When = { date: string; start?: string; end?: string }
// the unused form is sent as null: changing an event from a day to an hour must clear the day
const when = (e: When) =>
  e.start
    ? { start: { dateTime: `${e.date}T${e.start}:00`, timeZone: TZ, date: null }, end: { dateTime: `${e.date}T${e.end || e.start}:00`, timeZone: TZ, date: null } }
    : { start: { date: e.date, dateTime: null }, end: { date: e.date, dateTime: null } }

export const createEvent = (db: Db, e: When & { summary: string }) => call(db, '', { method: 'POST', body: JSON.stringify({ summary: e.summary, ...when(e) }) })

/** Renames an event and, when a date is given, moves it. Without one its times stay exactly as they are. */
export const updateEvent = (db: Db, id: string, e: { summary: string } & Partial<When>) =>
  call(db, `/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ summary: e.summary, ...(e.date && when({ ...e, date: e.date })) }) })

export const deleteEvent = (db: Db, id: string) => call(db, `/${encodeURIComponent(id)}`, { method: 'DELETE' })

/** Day key (YYYY-MM-DD) and a short time label for display. */
export function eventDay(e: CalEvent) {
  return e.start.date ?? new Date(e.start.dateTime!).toLocaleDateString('en-CA', { timeZone: TZ })
}
export function eventTime(e: CalEvent) {
  if (!e.start.dateTime) return 'Sepanjang hari'
  const f = (s: string) => new Date(s).toLocaleTimeString('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
  return `${f(e.start.dateTime)}–${f(e.end.dateTime ?? e.start.dateTime)}`
}
