import './box.css'
import { useEffect, useState } from 'react'
import { ANY, wantsSomething, type Custom, type Wanted } from '../src/shared/custom.ts'
import type { Sorted } from '../src/shared/types.ts'
import { Choice, Line, PaperBlur, Pick, Way } from './controls.tsx'
import { desk } from './desk.ts'
import { Glides } from './glides.tsx'
import { ICONS, iconOf } from './label.tsx'
import type { Mail } from './mails.ts'
import { atButton, Menu, type At } from './menu.tsx'
import { nameTaken } from './menus.ts'
import { nextId, settings } from './settings.ts'
import { Sign } from './signs.tsx'
import { source } from './source.ts'
import { WhoField } from './who.tsx'

const KINDS: [Sorted, string][] = [
  ['important', 'Important'],
  ['news', 'News'],
  ['notifications', 'Notifications'],
  ['other', 'Other'],
]
const ONLY = [
  ['unread', 'Unread'],
  ['starred', 'Starred'],
  ['files', 'With files'],
] as const

const time = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** What one can turn on next to others. */
const Tick = (props: { on: boolean; children: string; turn: () => void }) => (
  <button type="button" aria-pressed={props.on} onClick={props.turn}>
    {props.children}
  </button>
)

/** How many of the things behind “More” are used. */
function extras(want: Wanted) {
  const { to, never, label, days, where, all } = want
  const n = [to.trim(), never.trim(), label, days, where !== 'inbox', !all].filter(Boolean).length
  return n ? `${n} used` : ''
}

type Found = { total: number; mails: Mail[] } | undefined
/** What it shows right now, so one sees at once whether it is what one means. */
function useFound(want: Wanted): Found {
  const [now, setNow] = useState<Found>()
  const said = JSON.stringify(want)
  useEffect(() => {
    if (!wantsSomething(want)) return setNow(undefined)
    let live = true
    // Not with every letter that is typed.
    const soon = setTimeout(
      () =>
        void source.peek(want).then(
          (got) => live && setNow(got),
          () => {},
        ),
      180,
    )
    return () => {
      live = false
      clearTimeout(soon)
    }
  }, [said])
  return now
}

/** The newest three. There is always room for that many, so nothing jumps while one types. */
const Shows = ({ now, something }: { now: Found; something: boolean }) => (
  <div className="sample mk-shows">
    {something && now?.mails.length ? (
      now.mails.map((mail) => (
        <p key={mail.id}>
          <span>{mail.who}</span>
          <span>{mail.subject}</span>
          <time>{time.format(mail.at)}</time>
        </p>
      ))
    ) : (
      <span className="mk-none">
        {something && now ? 'Nothing fits yet' : 'The newest mails that fit show up here'}
      </span>
    )}
  </div>
)

/** Makes a mailbox with mails of one's own choice, or changes one. */
export function BoxPane({ id, leave }: { id?: number | undefined; leave: () => void }) {
  const { customs, labels, row } = settings.use()
  const old = customs.find((one) => one.id === id)
  const [name, setName] = useState(old?.name ?? '')
  const [icon, setIcon] = useState(old?.icon ?? 'users')
  const [want, setWant] = useState<Wanted>({ ...ANY, ...old?.want })
  const [menu, setMenu] = useState<At>()
  const [more, setMore] = useState(() => !!old && !!extras(old.want))
  const change = (patch: Partial<Wanted>) => setWant((old) => ({ ...old, ...patch }))
  const called = name.trim()
  const taken = !!called && called !== old?.name && nameTaken(called)
  const something = wantsSomething(want)
  const now = useFound(want)
  const ready = !!called && !taken && something

  const save = () => {
    if (!ready) return
    // Without the comma that waited for one more.
    const tidy = (text: string) =>
      text
        .split(',')
        .map((one) => one.trim())
        .filter(Boolean)
        .join(', ')
    const { from, to, words, never } = want
    const next: Custom = {
      id: old?.id ?? nextId(customs),
      name: called,
      icon,
      want: { ...want, from: tidy(from), to: tidy(to), words: tidy(words), never: tidy(never) },
    }
    settings.save({
      customs: old ? customs.map((one) => (one.id === old.id ? next : one)) : [...customs, next],
      row: old ? row.map((one) => (one === old.name ? called : one)) : [...row, called],
    })
    leave()
    desk.go(called)
  }
  const drop = () => {
    settings.save({
      customs: customs.filter((one) => one.id !== old!.id),
      row: row.filter((one) => one !== old!.name),
    })
    leave()
    desk.say({ text: `${old!.name} is gone, its mails are all still there`, icon: 'check' })
  }

  const people = (what: 'from' | 'to' | 'never', label: string, hint: string) => (
    <Line label={label}>
      <WhoField
        label={label}
        value={want[what]}
        hint={hint}
        own={what === 'to'}
        change={(next) => setWant((old) => ({ ...old, [what]: next }))}
      />
    </Line>
  )
  const type = (what: 'words', label: string, hint: string) => (
    <Line label={label}>
      <input
        className="input mk-in"
        aria-label={label}
        spellCheck={false}
        value={want[what]}
        placeholder={hint}
        onChange={(e) => change({ [what]: e.target.value })}
      />
    </Line>
  )

  return (
    <>
      <div
        className="paper-box mk"
        onKeyDown={(e) =>
          e.key === 'Enter' && !e.defaultPrevented && e.target instanceof HTMLInputElement && save()
        }
      >
        <div className="paper-cut">
          <div className="paper">
            <header className="dialog-head">
              <h2>{old ? 'Edit mailbox' : 'New mailbox'}</h2>
              <button type="button" className="tab only-icon" aria-label="Close" onClick={leave}>
                <Sign name="close" size={16} />
              </button>
            </header>
            {/* When More opens or folds, what stands below it goes along. */}
            <Glides className="page" of={more}>
              <Line
                label="Name"
                note={taken && <span data-bad>There is one called that already</span>}
              >
                <button
                  type="button"
                  className="pill only mk-icon"
                  aria-label="Icon"
                  aria-expanded={!!menu}
                  onClick={(e) => setMenu(atButton(e.currentTarget))}
                >
                  <Sign name={iconOf(icon) ?? 'mailbox'} size={16} />
                </button>
                <input
                  data-first
                  className="input mk-in"
                  aria-label="Name"
                  maxLength={40}
                  value={name}
                  placeholder="Clients"
                  onChange={(e) => setName(e.target.value)}
                />
              </Line>
              {people('from', 'From', 'ida@example.com, @shop.com')}
              {type('words', 'With the words', 'invoice, receipt')}
              <Line label="Kind">
                <div className="choice" role="group" aria-label="Kind">
                  {KINDS.map(([kind, label]) => (
                    <Tick
                      key={kind}
                      on={want.kinds.includes(kind)}
                      turn={() =>
                        change({
                          kinds: want.kinds.includes(kind)
                            ? want.kinds.filter((one) => one !== kind)
                            : [...want.kinds, kind],
                        })
                      }
                    >
                      {label}
                    </Tick>
                  ))}
                </div>
              </Line>
              <Line label="Only">
                <div className="choice" role="group" aria-label="Only">
                  {ONLY.map(([what, label]) => (
                    <Tick key={what} on={want[what]} turn={() => change({ [what]: !want[what] })}>
                      {label}
                    </Tick>
                  ))}
                </div>
              </Line>
              <Way
                label="More"
                note={more ? '' : extras(want)}
                open={more}
                turn={() => setMore(!more)}
              >
                {people('to', 'Sent to', 'one of your addresses')}
                {people('never', 'But never', '@ads.com, or a word in the subject')}
                <Line label="Label">
                  <Pick
                    label="Label"
                    now={labels.find((one) => one.id === want.label)?.name ?? 'Any'}
                    content={{
                      sheet: [
                        {
                          label: 'Any',
                          ...(!want.label && { on: true }),
                          run: () => change({ label: 0 }),
                        },
                        ...labels.map((one) => ({
                          label: one.name,
                          color: one.color,
                          ...(one.id === want.label && { on: true }),
                          run: () => change({ label: one.id }),
                        })),
                      ],
                    }}
                  />
                </Line>
                <Line label="Where">
                  <Choice
                    label="Where"
                    value={want.where}
                    of={[
                      ['inbox', 'Inbox'],
                      ['all', 'Archive and folders too'],
                    ]}
                    change={(where) => change({ where })}
                  />
                </Line>
                <Line label="From the last">
                  <Choice
                    label="From the last"
                    value={want.days}
                    of={[
                      [7, '7 days'],
                      [30, '30 days'],
                      [365, 'Year'],
                      [0, 'Any time'],
                    ]}
                    change={(days) => change({ days })}
                  />
                </Line>
                <Line label="What has to fit">
                  <Choice
                    label="What has to fit"
                    value={want.all ? 'all' : 'any'}
                    of={[
                      ['all', 'All of it'],
                      ['any', 'One thing is enough'],
                    ]}
                    change={(how) => change({ all: how === 'all' })}
                  />
                </Line>
              </Way>
              <Shows now={now} something={something} />
            </Glides>
          </div>
          <PaperBlur />
        </div>
      </div>
      <footer className="dialog-base mk-base">
        <small className="mk-count" role="status">
          {!something
            ? 'Say which mails you want'
            : !now
              ? 'Looking'
              : now.total === 1
                ? 'One mail fits'
                : `${now.total || 'No'} mails fit`}
        </small>
        <span className="grow" />
        {old && (
          <button type="button" className="tab" data-red onClick={drop}>
            Delete
          </button>
        )}
        <button type="button" className="tab" onClick={leave}>
          Cancel
        </button>
        <button type="button" className="pill" data-main disabled={!ready} onClick={save}>
          {old ? 'Save' : 'Create'}
        </button>
      </footer>
      {menu && (
        <Menu
          label="Icon"
          at={menu}
          content={{
            title: 'Icon',
            wide: 268,
            sheet: [],
            body: () => (
              <div className="looks">
                <div className="looks-icons" role="radiogroup" aria-label="Icon">
                  {ICONS.map((one) => (
                    <button
                      key={one}
                      type="button"
                      role="radio"
                      aria-checked={one === icon}
                      aria-label={one}
                      onClick={() => setIcon(one)}
                    >
                      <Sign name={one} size={18} />
                    </button>
                  ))}
                </div>
              </div>
            ),
          }}
          onClose={() => setMenu(undefined)}
        />
      )}
    </>
  )
}
