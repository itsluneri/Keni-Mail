import type { Metadata } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import './page.css'

const runde = localFont({
  src: [
    {
      path: '../../node_modules/@fontsource/open-runde/files/open-runde-latin-400-normal.woff2',
      weight: '400',
    },
    {
      path: '../../node_modules/@fontsource/open-runde/files/open-runde-latin-500-normal.woff2',
      weight: '500',
    },
    {
      path: '../../node_modules/@fontsource/open-runde/files/open-runde-latin-600-normal.woff2',
      weight: '600',
    },
  ],
})

export const metadata: Metadata = {
  title: 'Mono Mail',
  description: 'A quiet, fast mail app for every account you have.',
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={runde.className}>
      <body>{children}</body>
    </html>
  )
}
