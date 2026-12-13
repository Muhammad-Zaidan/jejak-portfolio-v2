import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Entry } from '@/lib/content'
import { requireOwner } from '@/lib/owner'
import { deleteEntry, saveEntry } from '../../actions'
import { Field, Select } from '@/components/fields'
import { RichEditor } from '@/components/rich-editor'
import { CoverField } from '@/components/cover-field'
import { SaveShortcut } from '../../command'
import { DraftState, TagPicker } from './editor-bits'

const blank = {
  id: '', type: 'note', visibility: 'draft', idea_stage: null, slug: null, category: null, tags: [],
  title_id: '', title_en: '', excerpt_id: '', excerpt_en: '', body_id: '', body_en: '', published_at: null, cover_url: null, featured: false,
} as unknown as Entry

export default async function EditEntry({ params, searchParams }: PageProps<'/admin/entries/[id]'>) {
  const db = await requireOwner()
  const { id } = await params
  const { saved, type, category } = await searchParams
  // "+ Baru" from the Proyek list starts a project article
  const project = category === 'project'
  const kind = (project ? 'article' : typeof type === 'string' ? type : 'note') as Entry['type']
  let e = { ...blank, type: kind, visibility: kind === 'article' ? 'draft' : 'private', category: project ? 'project' : null } as Entry
  if (id !== 'new') {
    const { data } = await db.from('entries').select('*').eq('id', id).maybeSingle()
    if (!data) notFound()
    e = data
  }
  // tags in use, most used first, and the owner's categories
  const [all, cats] = await Promise.all([db.from('entries').select('tags'), db.from('entry_categories').select('slug, name_id').order('sort')])
  const uses = new Map<string, number>()
  for (const r of all.data ?? []) for (const t of r.tags as string[]) if (t !== 'contoh') uses.set(t, (uses.get(t) ?? 0) + 1)
  const known = [...uses].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const shared = e.slug && (e.visibility === 'public' || e.visibility === 'unlisted')
  // notes, ideas and journal entries are private jottings: only the fields they need
  const note = e.type !== 'article'
  const back = note ? ['/admin/entries?kind=notes', 'Catatan'] : e.category === 'project' ? ['/admin/entries?category=project', 'Proyek'] : ['/admin/entries', 'Tulisan']

  return (
    <form action={saveEntry} className="ed">
      <input type="hidden" name="id" value={e.id} />
      {/* top bar: where you are, which language, how long, and saving; stays in reach while writing */}
      <div className="ed-bar">
        <p className="note min-w-0 truncate"><Link className="lift" href={back[0]}>{back[1]}</Link> / {id === 'new' ? 'baru' : e.slug || 'edit'}</p>
        <fieldset className="ed-lang">
          <legend className="sr-only">Bahasa yang ditulis</legend>
          <label><input type="radio" name="edlang" value="id" defaultChecked className="sr-only" />ID</label>
          <label><input type="radio" name="edlang" value="en" className="sr-only" />EN</label>
        </fieldset>
        <span className="ml-auto flex items-center gap-3">
          <DraftState />
          {saved && <span role="status" className="note">Tersimpan</span>}
          {shared && <Link className="note lift" href={`/id/writing/${e.slug}`} target="_blank">Lihat ↗</Link>}
          <button className="btn">Simpan</button>
          <SaveShortcut />
        </span>
      </div>

      <div className="ed-grid">
        {/* the page itself: title, summary, body, one language at a time */}
        <div className="ed-page">
          {(['id', 'en'] as const).map((l) => (
            <div key={l} className="ed-langpane" data-lang={l}>
              <textarea name={`title_${l}`} defaultValue={e[`title_${l}`]} rows={1} placeholder={l === 'id' ? 'Judul' : 'Title (English)'} className="ed-title" aria-label={`Judul ${l}`} />
              {!note && (
                <textarea name={`excerpt_${l}`} defaultValue={e[`excerpt_${l}`]} rows={1} placeholder={l === 'id' ? 'Ringkasan satu kalimat: tampil di kartu, Google, dan saat dibagikan' : 'One-line summary'} className="ed-sub" aria-label={`Ringkasan ${l}`} />
              )}
              <RichEditor name={`body_${l}`} initial={e[`body_${l}`]} />
            </div>
          ))}
        </div>

        {/* publishing details, out of the way of the writing */}
        <aside className="ed-side">
          <div className="grid grid-cols-2 gap-3">
            <Select name="type" label="Jenis" value={e.type} options={[['note', 'Catatan'], ['idea', 'Ide'], ['article', 'Artikel'], ['journal', 'Jurnal']]} />
            <Select name="visibility" label="Status" value={e.visibility} options={[['draft', 'Draft'], ['private', 'Privat'], ['unlisted', 'Unlisted (via tautan)'], ['public', 'Publik']]} />
            {e.type === 'idea' && <Select name="idea_stage" label="Tahap ide" value={e.idea_stage ?? ''} options={[['', '—'], ['new', 'Baru'], ['exploring', 'Dieksplorasi'], ['converted', 'Jadi proyek/tulisan'], ['archived', 'Diarsipkan']]} />}
            {!note && (
              <>
                <Select name="category" label="Kategori" value={e.category ?? ''} options={[['', '—'], ...(cats.data ?? []).map((c): [string, string] => [c.slug, c.name_id])]} />
                <Field name="published_at" label="Terbit" value={e.published_at?.slice(0, 10) ?? ''} type="date" />
              </>
            )}
          </div>
          {!note && <Field name="slug" label="Alamat (slug)" value={e.slug ?? ''} placeholder="otomatis dari judul" />}
          <TagPicker value={e.tags} known={known} />
          {!note && (
            <>
              <CoverField value={e.cover_url} />
              <label className="check">
                <input type="checkbox" name="featured" defaultChecked={e.featured} />
                Proyek pilihan di beranda
              </label>
              {shared && (
                <div className="grid gap-1">
                  <span className="note">Tampilan saat dibagikan</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/id/writing/${e.slug}/card.png?v=${encodeURIComponent(e.updated_at ?? '')}`} alt="Pratinjau kartu share" className="ed-og" loading="lazy" />
                </div>
              )}
            </>
          )}
          {e.id && <button formAction={deleteEntry} formNoValidate data-confirm="Hapus tulisan ini permanen? Tidak bisa dikembalikan." className="note lift mt-4 justify-self-start text-accent">Hapus permanen</button>}
        </aside>
      </div>
    </form>
  )
}

// Reads the session and the URL on every request; no instant-navigation shell for the back office.
export const instant = false
