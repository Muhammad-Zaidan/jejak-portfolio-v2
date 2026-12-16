import type { CSSProperties, ReactNode } from 'react'
import type { Locale } from '@/lib/i18n'

/**
 * Sites that are already online, each with a small line-drawn mark in the portfolio's own hand (not the products'
 * logos, so the grid reads as one set). Add a site by adding a row; keep the description to one sentence.
 */
type Site = { name: string; url: string; icon: keyof typeof icons; desc: Record<Locale, string> }

export const liveSites: Site[] = [
  {
    name: 'CupOfMockup',
    url: 'https://cup-of-mockup.vercel.app',
    icon: 'mockup',
    desc: {
      id: 'Ubah screenshot biasa jadi mockup dan video pamer yang rapi. Gratis, jalan penuh di browser.',
      en: 'Turn plain screenshots into polished mockups and showcase videos. Free, runs fully in the browser.',
    },
  },
  {
    name: 'KendaliLab',
    url: 'https://control-system-is-fun.vercel.app',
    icon: 'control',
    desc: {
      id: 'Belajar sistem kendali dari nol: materi bergambar, kuis, dan E-Trainer untuk menala PID dan LQR.',
      en: 'Learn control systems from zero: illustrated lessons, quizzes and an E-Trainer to tune PID and LQR.',
    },
  },
  {
    name: 'LadderCircus',
    url: 'https://ladder-circus.vercel.app',
    icon: 'ladder',
    desc: {
      id: 'Susun program ladder PLC dari template, simulasikan di browser, lalu ekspor ke CX-Programmer, GX Works, atau Machine Expert.',
      en: 'Build PLC ladder programs from templates, simulate them in the browser, then export to CX-Programmer, GX Works or Machine Expert.',
    },
  },
  {
    name: 'GitHub Flex',
    url: 'https://github-flex-nine.vercel.app',
    icon: 'flex',
    desc: {
      id: 'Masukkan username GitHub, dapat peringkat dan kartu statistik yang siap dibagikan.',
      en: 'Drop a GitHub username, get a rank and a stats card ready to share.',
    },
  },
  {
    name: '3D Print Calc',
    url: 'https://3dprint-calc-fawn.vercel.app',
    icon: 'cube',
    desc: {
      id: 'Hitung harga cetak 3D dari file STL atau G-code: filamen, listrik, tenaga, sampai teks penawaran.',
      en: 'Price 3D prints from STL or G-code: filament, power, labour, right up to a ready-made quote.',
    },
  },
  {
    name: 'PID Simulator',
    url: 'https://website-trainer-pid.vercel.app',
    icon: 'scope',
    desc: {
      id: 'Simulator kendali PID dengan osiloskop, beberapa plant siap pakai, dan tombol gangguan.',
      en: 'A PID control simulator with an oscilloscope, ready-made plants and a disturbance button.',
    },
  },
]

const icons = {
  mockup: (
    <>
      <rect x="2.5" y="4" width="14" height="11" rx="1.6" />
      <path d="M2.5 7.2h14" />
      <rect x="14.5" y="9" width="7" height="11.5" rx="1.6" />
    </>
  ),
  control: (
    <>
      <path d="M3 7.5h18" strokeDasharray="2 2.2" />
      <path d="M3 19.5h2.5c3 0 3-14 7-14 3.4 0 3 3.2 5.5 2.2 1.4-.6 2-.7 3-.7" />
    </>
  ),
  ladder: (
    <>
      <path d="M3.5 3v18M20.5 3v18M3.5 9h4.5M8 6.5v5M11 6.5v5M11 9h3.5M20.5 9h-1.5M3.5 16h17" />
      <circle cx="16.8" cy="9" r="2.2" />
    </>
  ),
  flex: <path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.4-4.1 6-.7z" />,
  cube: (
    <>
      <path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z" />
      <path d="M4 7.4l8 4.6 8-4.6M12 12v9.2" />
    </>
  ),
  scope: (
    <>
      <rect x="2.5" y="4" width="19" height="14" rx="1.6" />
      <path d="M5 13h2.5V8H11v5h2.5V8H17v5h2" />
      <path d="M8 21h8" />
    </>
  ),
} satisfies Record<string, ReactNode>

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/** The live-sites grid: mark, name, address, one line on what it does; the whole card opens the site in a new tab. */
export function Live({ lang, open }: { lang: Locale; open: string }) {
  return (
    <ul className="live-grid">
      {liveSites.map((s, i) => (
        <li key={s.url} style={{ '--i': i } as CSSProperties}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="live-card group">
            <span className="live-icon" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{icons[s.icon]}</svg>
            </span>
            <span className="live-body">
              <span className="live-top">
                <span className="live-name">{s.name}</span>
                <span className="live-num">{String(i + 1).padStart(2, '0')}</span>
              </span>
              <span className="live-desc">{s.desc[lang]}</span>
              <span className="live-foot">
                <span className="live-host"><span className="live-dot" aria-hidden />{host(s.url)}</span>
                <span className="live-open">{open} <span className="live-arrow" aria-hidden>↗</span></span>
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}
