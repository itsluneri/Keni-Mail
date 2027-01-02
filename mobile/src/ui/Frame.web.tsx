import { useRef, useState } from 'react'

/** The same in a browser, where a mail stands in a closed-off frame. */
export function Frame({ page, onHigh }: { page: string; onHigh: (high: number) => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [high, setHigh] = useState(60)
  const look = () => {
    const inside = frame.current?.contentDocument
    if (!inside) return
    const { body, documentElement: root } = inside
    body.style.zoom = ''
    const wide = Math.max(body.scrollWidth, root.scrollWidth)
    if (wide > root.clientWidth + 2) body.style.zoom = String(root.clientWidth / wide)
    const next = Math.ceil(body.getBoundingClientRect().height)
    setHigh(next)
    onHigh(next)
  }
  return (
    <iframe
      ref={frame}
      title="Mail"
      srcDoc={page}
      sandbox="allow-same-origin allow-popups"
      onLoad={() => {
        look()
        setTimeout(look, 200)
        frame.current?.contentDocument?.addEventListener('click', (event) => {
          const link = (event.target as Element).closest?.('a[href]')
          if (!link) return
          event.preventDefault()
          const to = link.getAttribute('href') ?? ''
          if (/^(https?|mailto):/i.test(to)) window.open(to, '_blank', 'noopener')
        })
      }}
      style={{ display: 'block', width: '100%', height: high, border: 0 }}
    />
  )
}
