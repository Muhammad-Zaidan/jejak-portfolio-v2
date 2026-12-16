'use client'
// Lines written while the phone has no signal, kept on the device until they can be sent. The offline page
// (public/os/offline.html) writes the same list.
export type Waiting = { id: string; text: string; kind?: string; day: string; now: string }
const KEY = 'os-queue'

export const waiting = (): Waiting[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}
export const keep = (w: Waiting) => localStorage.setItem(KEY, JSON.stringify([...waiting(), w]))
export const drop = (id: string) => localStorage.setItem(KEY, JSON.stringify(waiting().filter((w) => w.id !== id)))

const two = (n: number) => String(n).padStart(2, '0')
/** This moment on the device's own clock, so "besok" typed offline still means the day after it was typed. */
export function stamp(d = new Date()) {
  return { id: crypto.randomUUID(), day: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, now: `${two(d.getHours())}:${two(d.getMinutes())}` }
}
