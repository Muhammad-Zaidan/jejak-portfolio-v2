'use client'
import { kindLabel, type Kind } from '@/lib/capture'
import { useCapture } from './use-capture'

/** Type anything; the line under the box says how it was understood before it is saved. `fixed` makes it one kind only. */
export function CaptureBox({ accounts, fixed, label, placeholder }: { accounts: string[]; fixed?: Kind; label: string; placeholder: string }) {
  const c = useCapture(accounts, fixed)
  return (
    <form
      className="card grid gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        c.save()
      }}
    >
      <label htmlFor="capture" className="card-title">{label}</label>
      <textarea
        id="capture"
        rows={2}
        className="field"
        placeholder={placeholder}
        value={c.text}
        onChange={(e) => c.type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            c.save()
          }
        }}
      />
      <p className={`capture-read ${c.done && !c.done.ok ? 'text-accent' : ''}`} role="status">
        {c.done ? `${c.done.ok ? '✓ ' : ''}${c.done.said}` : c.read ? `→ ${c.read}` : 'Enter menyimpan, Shift+Enter baris baru.'}
      </p>
      <div className="flex items-center gap-2">
        {!fixed && (
          <select value={c.kind ?? ''} onChange={(e) => c.setKind((e.target.value || undefined) as Kind | undefined)} className="field w-auto!" aria-label="Simpan sebagai">
            <option value="">Otomatis</option>
            {Object.entries(kindLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        )}
        <button className="btn ml-auto" disabled={c.busy || !c.text.trim()}>{c.busy ? 'Menyimpan…' : 'Simpan'}</button>
      </div>
    </form>
  )
}
