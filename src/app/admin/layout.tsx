import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import '../globals.css'
import { fontVars } from '../fonts'
import { Logo } from '@/components/logo'
import { signOut } from './actions'
import { AdminNav } from './nav'
import { CommandPalette, PaletteButton } from './command'
import { Pwa } from './pwa'
import { configured, sessionDb } from '@/lib/supabase'
import { TabBar } from './tabbar'
import { Instant } from './instant'
import { ThemeScript, ThemeToggle } from '@/components/theme'

export const metadata: Metadata = {
  title: { default: 'Personal OS', template: '%s · Personal OS' },
  robots: { index: false, follow: false },
  // installable from the browser's "Add to Home Screen", opening straight into the dashboard like an app
  manifest: '/os/manifest.webmanifest',
  icons: { icon: '/os/favicon-32.png', apple: '/os/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Personal OS', statusBarStyle: 'black-translucent' },
}
export const viewport: Viewport = { themeColor: '#0c0b0b', viewportFit: 'cover', width: 'device-width', initialScale: 1 }
// Private and per-request anyway: skip instant-navigation shells for the back office.
export const instant = false

/** The box knows the wallets by name, so "kopi 25rb cash" is read right. Signed out, row level security returns none. */
async function Palette() {
  await connection() // per request, like every admin page
  const { data } = configured ? await (await sessionDb()).from('accounts').select('name').order('name') : { data: null }
  return <CommandPalette accounts={(data ?? []).map((a) => a.name as string)} />
}

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <html lang="id" className={fontVars} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="v2 admin min-h-dvh">
        <Suspense>
          <Palette />
        </Suspense>
        <Suspense>
          <Instant />
        </Suspense>
        <Pwa />
        <div className="admin-shell mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-8 px-4 py-6 sm:px-8 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-14">
          <aside className="admin-aside lg:sticky lg:top-6 lg:self-start">
            <Link href="/admin" className="inline-flex" aria-label="Admin">
              <Logo className="h-7" />
            </Link>
            <p className="note mt-1">Personal OS</p>
            <PaletteButton />
            <Suspense>
              <AdminNav />
            </Suspense>
            <div className="admin-aside-foot hidden lg:flex">
              <ThemeToggle />
              <Link href="/" className="note link">Lihat situs ↗</Link>
              <form action={signOut}><button className="note link">Keluar</button></form>
            </div>
          </aside>
          <main className="min-w-0">
            {/* Admin pages read the session cookie, so they render per request. */}
            <Suspense fallback={<div className="skeleton" aria-label="Memuat" />}>{children}</Suspense>
          </main>
        </div>
        <TabBar signOut={signOut} />
      </body>
    </html>
  )
}
