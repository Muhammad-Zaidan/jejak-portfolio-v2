'use client'
import { useEffect } from 'react'

/** The bar above the sheets: save as PDF and switch copies. Hidden in print. Also fits the A4 sheets to a phone. */
export function Toolbar({ presets, current, lang }: { presets: { slug: string; name: string }[]; current: string; lang: 'id' | 'en' }) {
  useEffect(() => {
    const fit = () => document.documentElement.style.setProperty('--fit', String(Math.min(1, (innerWidth - 24) / 794)))
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  const id = lang === 'id'
  return (
    <div className="pdf-bar" role="toolbar" aria-label={id ? 'Portofolio PDF' : 'Portfolio PDF'}>
      {presets.length > 1 && (
        <nav className="pdf-presets" aria-label={id ? 'Versi' : 'Version'}>
          {presets.map((p) => (
            <a key={p.slug} href={`/pdf/${p.slug}`} aria-current={p.slug === current ? 'page' : undefined}>
              {p.name}
            </a>
          ))}
        </nav>
      )}
      <p className="pdf-hint">{id ? 'Di jendela cetak, pilih Simpan sebagai PDF.' : 'In the print window, choose Save as PDF.'}</p>
      <button type="button" className="pdf-save" onClick={() => print()}>
        {id ? 'Unduh PDF' : 'Download PDF'}
      </button>
    </div>
  )
}
