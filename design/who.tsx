import './who.css'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ANY } from '../src/shared/custom.ts'
import { FREE, hostOf, siteOf } from '../src/shared/domain.ts'
import { match } from './match.tsx'
import { siteOf as logoSite, type Mail } from './mails.ts'
import { hasLogo, Logo } from './logo.tsx'
import { FADE } from './motion.ts'
import { settings } from './settings.ts'
import { Sign } from './signs.tsx'
import { source } from './source.ts'
import { addressOf } from './threads.ts'

type Who = { put: string; name: string; note: string; mail?: Mail }

/** Everybody whose mails the word fits, the ones who write the most first, and the company behind them. */
async function senders(word: string): Promise<Who[]> {
  const { mails } = await source.peek({ ...ANY, from: word, where: 'all' }, 80)
  const all = new Map<string, { mail: Mail; n: number }>()
  for (const mail of mails) {
    const address = addressOf(mail).toLowerCase()
    const one = all.get(address)
    if (one) one.n++
    else if (address.includes('@')) all.set(address, { mail, n: 1 })
  }
  const found = [...all].sort((a, b) => b[1].n - a[1].n)
  const sites = new Map<string, number>()
  for (const [address] of found) {
    const site = siteOf(hostOf(address))
    if (!FREE.has(site)) sites.set(site, (sites.get(site) ?? 0) + 1)
  }
  const [site] = [...sites].sort((a, b) => b[1] - a[1])[0] ?? []
  const people = found.slice(0, 5).map(([address, { mail }]) => ({
    put: address,
    name: mail.who || address,
    note: mail.who && mail.who.toLowerCase() !== address ? address : '',
    mail,
  }))
  if (!site || word.startsWith('@')) return people
  const everybody = { put: `@${site}`, name: `Everybody at ${site}`, note: '' }
  // Whoever types the name of a company means all of it. Else it is only an idea at the end.
  return site.includes(word) ? [everybody, ...people] : [...people, everybody]
}

/** One's own addresses, for mail that was sent to one of them. */
const mine = async (word: string): Promise<Who[]> =>
  settings
    .get()
    .owners.flatMap(({ address, others }) => [address, ...others])
    .filter((address) => address.toLowerCase().includes(word))
    .slice(0, 6)
    .map((address) => ({ put: address, name: address, note: '' }))

/** What one has typed stands out, if it is in there at all. */
const fitting = (text: string, word: string) =>
  text.toLowerCase().includes(word) ? match(text, word) : text

/** What stands behind the last comma is what somebody is typing right now. */
const lastOf = (text: string) => text.slice(text.lastIndexOf(',') + 1).trim()

/** A field for people or companies. While one types, it shows who fits. */
export function WhoField(props: {
  label: string
  value: string
  hint: string
  own?: boolean
  change: (value: string) => void
}) {
  const { value } = props
  const [on, setOn] = useState(false)
  const [at, setAt] = useState(0)
  const [found, setFound] = useState<{ word: string; all: Who[] }>({ word: '', all: [] })
  const field = useRef<HTMLInputElement>(null)
  const word = lastOf(value).toLowerCase()
  useEffect(() => {
    if (!on || (!word && !props.own)) return
    let live = true
    const soon = setTimeout(
      () =>
        void (props.own ? mine : senders)(word).then(
          (all) => {
            if (!live) return
            setAt(0)
            setFound({ word, all })
          },
          () => {},
        ),
      90,
    )
    return () => {
      live = false
      clearTimeout(soon)
    }
  }, [on, word])

  const chosen = value
    .split(',')
    .map((one) => one.trim().toLowerCase())
    .filter(Boolean)
  const fits = on && (word || props.own) ? found.all.filter(({ put }) => !chosen.includes(put)) : []
  const pick = ({ put }: Who) => {
    const before = value.slice(0, value.lastIndexOf(',') + 1)
    props.change(`${before}${before && ' '}${put}, `)
    setFound({ word: '', all: [] })
    field.current?.focus()
  }
  const press = (e: KeyboardEvent) => {
    if (!fits.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + fits.length) % fits.length)
    } else if ((e.key === 'Enter' || e.key === 'Tab') && word && fits[at]) {
      e.preventDefault()
      pick(fits[at])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOn(false)
    }
  }

  // It keeps what stood in it while it fades out.
  const there = fits.length > 0
  const [list, setList] = useState<{
    all: Who[]
    word: string
    left: number
    top: number
    wide: number
  }>()
  const names = fits.map(({ put }) => put).join()
  useLayoutEffect(() => {
    if (there) {
      const room = field.current!.closest('.dialog')!.getBoundingClientRect()
      const { left, bottom, width } = field.current!.getBoundingClientRect()
      const wide = Math.max(width, 340)
      return setList({
        all: fits,
        word: found.word,
        left: left + width - wide - room.left,
        top: bottom + 6 - room.top,
        wide,
      })
    }
    const done = setTimeout(() => setList(undefined), FADE.duration)
    return () => clearTimeout(done)
  }, [names])

  // It stands at its field. When the page moves below it, it goes.
  useEffect(() => {
    if (!there) return
    const off = () => setOn(false)
    addEventListener('scroll', off, true)
    return () => removeEventListener('scroll', off, true)
  }, [there])

  return (
    <>
      <input
        ref={field}
        className="input mk-in"
        aria-label={props.label}
        role="combobox"
        aria-expanded={there}
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder={props.hint}
        onFocus={() => setOn(true)}
        onBlur={() => {
          setOn(false)
          // The comma for the next one isn't needed any more.
          const tidy = value.replace(/[\s,]+$/, '')
          if (tidy !== value) props.change(tidy)
        }}
        onChange={(e) => {
          setOn(true)
          props.change(e.target.value)
        }}
        onKeyDown={press}
      />
      {list &&
        createPortal(
          <div
            className="suggest who"
            role="listbox"
            aria-label={props.label}
            data-gone={!there || undefined}
            style={{ left: list.left, top: list.top, width: list.wide }}
          >
            {list.all.map((one, n) => (
              <button
                key={one.put}
                type="button"
                role="option"
                aria-selected={n === at}
                tabIndex={-1}
                data-on={n === at || undefined}
                onPointerMove={() => n !== at && setAt(n)}
                onPointerDown={(e) => {
                  e.preventDefault()
                  pick(one)
                }}
              >
                <span className="who-face" aria-hidden>
                  {one.mail && hasLogo(logoSite(one.mail)) ? (
                    <Logo site={logoSite(one.mail)!} size={16} />
                  ) : (
                    <Sign name={one.put.startsWith('@') ? 'building' : 'from'} size={16} />
                  )}
                </span>
                <span>{fitting(one.name, list.word)}</span>
                {one.note && <small>{fitting(one.note, list.word)}</small>}
              </button>
            ))}
          </div>,
          field.current!.closest('.dialog')!,
        )}
    </>
  )
}
