import type { Metadata } from 'next'
import '../globals.css'
import './pdf.css'
import { fontVars } from '../fonts'
import { site as env } from '@/lib/i18n'

// Its own root: the portfolio PDF is a stack of A4 sheets with no site header, footer or smooth scrolling.
export const metadata: Metadata = { metadataBase: new URL(env.url), robots: { index: false, follow: false } }

export default function PdfLayout({ children }: LayoutProps<'/pdf'>) {
  return (
    <html lang="id" className={fontVars}>
      <body className="pdf">{children}</body>
    </html>
  )
}
