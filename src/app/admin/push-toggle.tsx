'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { savePush } from './actions'

/** Asks this device for permission and signs it up for reminders; a first notification proves that it works. */
export function PushToggle({ publicKey }: { publicKey: string }) {
  const router = useRouter()
  const [say, setSay] = useState('')
  const [busy, setBusy] = useState(false)
  const turnOn = async () => {
    const iphone = /iPhone|iPad/.test(navigator.userAgent)
    if (!('PushManager' in window)) {
      setSay(iphone ? 'Di iPhone, notifikasi hanya jalan dari aplikasi di layar utama: buka di Safari, ketuk Bagikan → Tambah ke Layar Utama, lalu buka dari ikon itu dan tekan tombol ini lagi.' : 'Browser ini belum mendukung notifikasi.')
      return
    }
    setBusy(true)
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setSay('Izin notifikasi ditolak. Nyalakan lagi lewat pengaturan situs di browser.')
        return
      }
      await navigator.serviceWorker.register('/sw.js', { scope: '/admin', updateViaCache: 'none' })
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
      const sent = await savePush(JSON.parse(JSON.stringify(sub)))
      setSay(sent ? 'Aktif. Notifikasi percobaan sudah dikirim ke perangkat ini.' : 'Perangkat tersimpan, tetapi notifikasi percobaan gagal terkirim. Coba lagi.')
      router.refresh()
    } catch (e) {
      setSay(`Gagal mengaktifkan: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid gap-2">
      <button type="button" className="btn justify-self-start" disabled={busy} onClick={turnOn}>{busy ? 'Menunggu…' : 'Aktifkan di perangkat ini'}</button>
      {say && <p role="status" className="note">{say}</p>}
    </div>
  )
}
