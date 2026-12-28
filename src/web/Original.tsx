import { useMemo, useState } from 'react'
import type { Draft } from '../shared/types.ts'
import { Avatar } from './Avatar.tsx'
import { long, nameOf } from './format.ts'
import { Frame, follow, point } from './Frame.tsx'
import { mailIn, prepare } from './html.ts'
import { Icon } from './icons.tsx'
import { Unfold } from './motion.tsx'
import { useApp } from './store.ts'

const NOTHING: Record<string, string> = {}

export function Original({ draft, start }: { draft: Draft; start: boolean }) {
  const always = useApp((s) => s.settings?.images === 'always')
  const [open, setOpen] = useState(start)
  const mail = useMemo(() => prepare(mailIn(draft.quote)), [draft.quote])
  const { original } = draft
  const wary = !!original?.wary
  const body =
    mail.kind === 'full' ? (
      <Frame
        content={mail}
        images={!wary && (always || !!original?.images)}
        quote
        original={false}
        inline={NOTHING}
        wary={wary}
      />
    ) : (
      <div
        className="prose"
        onClick={(event) => follow(event, wary)}
        onAuxClick={(event) => event.button === 1 && follow(event, wary)}
        onMouseOver={point}
      >
        <div dangerouslySetInnerHTML={{ __html: mail.body }} />
        {mail.quote && <div className="quoted" dangerouslySetInnerHTML={{ __html: mail.quote }} />}
      </div>
    )
  return (
    <section className="original" aria-label="The message this is about">
      <button
        type="button"
        className="original-head"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {original && !wary && <Avatar site={original.logo} />}
        <strong>{original ? nameOf(original.from) : 'Earlier message'}</strong>
        {original && <span>{open ? original.from.address : original.snippet}</span>}
        {original && <time>{long(original.date)}</time>}
        <Icon name="chevron-down" size={14} />
      </button>
      <Unfold open={open}>{body}</Unfold>
    </section>
  )
}
