import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import icon from './icon.png'
import { CONTACT } from './shop'

export const Line = ({ middle }: { middle?: boolean }) => (
  <div className="line">
    <i />
    {middle && <i />}
    <i />
  </div>
)

export const Brand = () => (
  <Link className="brand" href="/">
    <Image src={icon} alt="" width={28} height={28} />
    Mono Mail
  </Link>
)

export const Footer = () => (
  <footer>
    <span>© 2026 Mono Mail</span>
    <Link href="/privacy">Privacy</Link>
    <Link href="/terms">Terms</Link>
    <Link href="/refunds">Refunds</Link>
  </footer>
)

export const Contact = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>

export const Legal = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="page">
    <nav>
      <Brand />
    </nav>
    <Line />
    <main className="legal">
      <h1>{title}</h1>
      <small>Last updated 27 December 2026</small>
      {children}
    </main>
    <Line />
    <Footer />
  </div>
)
