import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describe, parseCapture } from '../src/lib/capture.ts'

// a Thursday
const today = '2026-12-17'
const read = (text, more = {}) => parseCapture(text, { today, now: '10:00', accounts: ['BCA', 'Cash', 'Mandiri'], ...more })
const is = (text, want, more) => {
  const got = read(text, more)
  for (const k in want) assert.equal(got[k], want[k], `${text} → ${k}`)
}

test('spending: an amount with no later date', () => {
  is('kopi 25rb', { kind: 'expense', amount: 25000, title: 'Kopi', due: null })
  is('kopi susu Rp 25.000 pakai cash', { kind: 'expense', amount: 25000, title: 'Kopi susu', account: 'Cash' })
  is('printer 1,5jt bca', { kind: 'expense', amount: 1500000, title: 'Printer', account: 'BCA' })
  is('parkir 2000', { kind: 'expense', amount: 2000, title: 'Parkir' })
  is('bensin 30k kemarin', { kind: 'expense', amount: 30000, title: 'Bensin', due: '2026-12-16' })
  is('makan 10 des 20rb', { kind: 'expense', amount: 20000, title: 'Makan', due: '2026-12-10' })
  is('gaji 3.500.000 mandiri', { kind: 'income', amount: 3500000, title: 'Gaji', account: 'Mandiri' })
})

test('to-dos: a later day, an hour, a repeat or a doing word', () => {
  is('bayar kos besok 500rb', { kind: 'task', title: 'Bayar kos 500rb', due: '2026-12-18', amount: null })
  is('meeting Ghifari senin jam 2 siang', { kind: 'task', title: 'Meeting Ghifari', due: '2026-12-21', at: '14:00' })
  is('telepon ibu jam 19.30', { kind: 'task', title: 'Telepon ibu', due: today, at: '19:30' })
  is('telepon ibu jam 9', { due: '2026-12-18', at: '09:00' }) // nine has passed today
  is('beli sabun', { kind: 'task', title: 'Beli sabun', due: null })
  is('olahraga tiap pagi', { kind: 'task', title: 'Olahraga', repeat: 'day', due: today, at: '07:00' })
  is('laporan tiap senin', { repeat: 'week', due: '2026-12-21', title: 'Laporan' })
  is('bersih kamar tiap minggu', { repeat: 'week', due: today })
  is('lari tiap hari minggu', { repeat: 'week', due: '2026-12-20' })
  is('bayar wifi tiap tanggal 5', { repeat: 'month', due: '2027-01-05', title: 'Bayar wifi' })
  is('tutup buku tiap tanggal 31', { repeat: 'month', due: '2026-12-31' })
  is('kumpul TA 5 jan', { kind: 'task', due: '2027-01-05', title: 'Kumpul TA' })
  is('servis motor tgl 3', { due: '2027-01-03' })
  is('cek oven 25/12', { due: '2026-12-25', title: 'Cek oven' })
  is('begadang nugas jam 12 malam', { due: '2026-12-18', at: '00:00' })
  is('perpanjang domain 2 minggu lagi', { due: '2026-12-31' })
  is('belanja besok\n- telur\n- susu', { kind: 'task', title: 'Belanja', rest: '- telur\n- susu' })
})

test('notes: plain words, several lines, or said so', () => {
  is('Rangkaian buck lebih stabil dengan C4 lebih besar', { kind: 'note', title: 'Rangkaian buck lebih stabil dengan C4 lebih besar' })
  is('Harga filamen 250rb\ntoko A lebih murah', { kind: 'note' })
  is('ide: aplikasi kos 2 juta user', { kind: 'idea', title: 'aplikasi kos 2 juta user' })
  is('catatan: beli besok', { kind: 'note', title: 'beli besok' })
  is('tugas: kopi 25rb', { kind: 'task', title: 'Kopi 25rb' })
})

test('a date that does not exist is left alone, and a choice made by hand wins', () => {
  is('rapat 31 feb', { due: null, kind: 'task', title: 'Rapat 31 feb' })
  is('kopi 25rb', { kind: 'note', title: 'kopi 25rb' }, { force: 'note' })
  is('beli sabun', { kind: 'expense', amount: null }, { force: 'expense' })
})

test('the reading is said back in one line', () => {
  assert.equal(describe(read('bayar kos besok jam 9'), today), 'Tugas · Bayar kos · besok 09.00')
  assert.equal(describe(read('kopi 25rb cash'), today), 'Pengeluaran · Rp 25.000 · Kopi · Cash')
})
