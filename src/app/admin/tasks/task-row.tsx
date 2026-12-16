import Link from 'next/link'
import { dayLabel, repeatLabel, type Task } from '@/lib/tasks'
import { deleteTask, postponeTask, toggleTask, updateTask } from '../actions'

/** One to-do: tick it off on the left, tap the words to change it. */
export function TaskRow({ t, today }: { t: Task; today: string }) {
  const meta = [t.due && `${dayLabel(t.due, today)}${t.at ? ` ${t.at.slice(0, 5).replace(':', '.')}` : ''}`, t.repeat && repeatLabel[t.repeat]].filter(Boolean).join(' · ')
  const late = !t.done_at && !!t.due && t.due < today
  return (
    <li className="task" data-row>
      <TaskCheck t={t} />
      <details className="fin-edit min-w-0">
        <summary>
          <span className={t.done_at ? 'text-muted line-through' : ''}>{t.title}</span>
          {(meta || t.note) && <span className={`note ${late ? 'text-accent' : ''}`}>{[meta, t.note.split('\n')[0]].filter(Boolean).join(' · ')}</span>}
        </summary>
        <form action={updateTask} className="fin-edit-form">
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="was_due" value={t.due ?? ''} />
          <input type="hidden" name="was_repeat" value={t.repeat ?? ''} />
          <label className="grid gap-1"><span className="note">Tugas</span><input name="title" defaultValue={t.title} maxLength={300} className="field" required /></label>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="grid gap-1"><span className="note">Tanggal</span><input type="date" name="due" defaultValue={t.due ?? ''} className="field" /></label>
            <label className="grid gap-1"><span className="note">Jam pengingat</span><input type="time" name="at" defaultValue={t.at?.slice(0, 5) ?? ''} className="field" /></label>
            <label className="grid gap-1"><span className="note">Ulangi</span>
              <select name="repeat" defaultValue={t.repeat ?? ''} className="field">
                <option value="">Tidak</option>
                {Object.entries(repeatLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <label className="grid gap-1"><span className="note">Catatan</span><textarea name="note" rows={2} defaultValue={t.note} maxLength={4000} className="field" /></label>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn">Simpan</button>
            {!t.done_at && t.due !== null && t.due <= today && <button formAction={postponeTask} className="btn btn-quiet">Tunda ke besok</button>}
            {t.entry_id && <Link href={`/admin/entries/${t.entry_id}`} className="note link">Buka catatannya →</Link>}
            <button formAction={deleteTask} className="note lift ml-auto text-accent" data-confirm={`Hapus "${t.title}"?`}>hapus</button>
          </div>
        </form>
      </details>
    </li>
  )
}

/** The round box. A repeating to-do goes straight to its next date. `to` is the page to come back to. */
export function TaskCheck({ t, to = '/admin/tasks' }: { t: Pick<Task, 'id' | 'title' | 'done_at'>; to?: string }) {
  return (
    <form action={toggleTask}>
      <input type="hidden" name="id" value={t.id} />
      <input type="hidden" name="to" value={to} />
      <button className={`task-check ${t.done_at ? 'is-on' : ''}`} aria-label={t.done_at ? `Belum selesai: ${t.title}` : `Selesai: ${t.title}`} data-remove />
    </form>
  )
}
