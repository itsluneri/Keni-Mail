import { useState } from 'react'
import { COLORS } from '../shared/folders.ts'
import type { Color, Label } from '../shared/types.ts'
import { Field } from './AddAccount.tsx'
import { DIVIDER, labelKey, move, orderOf } from './boxes.ts'
import { engine } from './engine.ts'
import { Finder } from './Finder.tsx'
import { Icon } from './icons.tsx'
import { Shift } from './motion.tsx'
import { alone, done, Head, open } from './Panel.tsx'
import { fail, get, goView, saveSettings, set, setLabel, toast, useApp } from './store.ts'
import type { Moving } from './store.ts'
import { IconButton, Popover, Switch } from './ui.tsx'

export function LabelTag({ id, link }: { id: number; link?: boolean }) {
  const label = useApp((s) => s.labels.find((one) => one.id === id && one.on))
  if (!label) return null
  const inside = <span>{label.name}</span>
  return link ? (
    <button
      type="button"
      className="folder-tag label-tag"
      data-color={label.color || undefined}
      onClick={() => goView({ kind: 'label', id })}
    >
      {inside}
    </button>
  ) : (
    <span className="folder-tag label-tag" data-color={label.color || undefined}>
      {inside}
    </span>
  )
}

export function LabelMenu({ moving }: { moving: Moving }) {
  const labels = useApp((s) => s.labels)
  const { ids, anchor, align } = moving
  const close = () => set({ labeling: null })
  const { route, thread, page } = get()
  const now =
    route.name === 'thread'
      ? (thread?.label ?? 0)
      : ids
          .map((id) => page.rows.find((row) => row.id === id)?.label ?? 0)
          .reduce((all, one) => (all === one ? all : 0))
  return (
    <Popover anchor={anchor} align={align ?? 'start'} onClose={close}>
      <Finder
        icon="tag"
        label="Label"
        placeholder="Label as"
        onClose={close}
        find={(query) => {
          const has = (name: string) => name.toLowerCase().includes(query.toLowerCase())
          const list = labels.filter((one) => one.on && has(one.name))
          return [
            ...list.map((one) => ({
              key: String(one.id),
              label: one.name,
              icon: 'tag' as const,
              color: one.color,
              current: one.id === now,
              run: () => void setLabel(one.id === now ? 0 : one.id, ids),
            })),
            ...(now && has('No label')
              ? [
                  {
                    key: 'none',
                    label: 'No label',
                    icon: 'x-circle' as const,
                    run: () => void setLabel(0, ids),
                  },
                ]
              : []),
            ...(query && !labels.some((one) => one.name.toLowerCase() === query.toLowerCase())
              ? [
                  {
                    key: 'new',
                    label: `Create “${query}”`,
                    icon: 'plus' as const,
                    run: () => {
                      engine
                        .saveLabel({ name: query, color: '', about: '', on: true })
                        .then((id) => setLabel(id, ids))
                        .catch(fail)
                    },
                  },
                ]
              : []),
          ]
        }}
      />
    </Popover>
  )
}

export function LabelsPane() {
  const labels = useApp((s) => s.labels)
  const settings = useApp((s) => s.settings)
  const order = orderOf(settings)
  const save = (label: Label, on: boolean) => void engine.saveLabel({ ...label, on }).catch(fail)
  return (
    <>
      <Head title="Labels" back="main">
        <button type="button" className="text-button end" onClick={() => open('label')}>
          <Icon name="plus" size={14} />
          New label
        </button>
      </Head>
      <div className="panel-part box-list">
        {labels.map((label) => {
          const key = labelKey(label.id)
          const up = order.includes(key) && order.indexOf(key) < order.indexOf(DIVIDER)
          return (
            <div key={label.id} className="setting box-row label-row">
              <button
                type="button"
                className="label-open"
                disabled={!label.on}
                data-tip={`Show all mail labeled ${label.name}`}
                onClick={() => {
                  open(null)
                  goView({ kind: 'label', id: label.id })
                }}
              >
                <Icon name="tag" size={16} data-color={label.color || undefined} />
                <span>{label.name}</span>
              </button>
              <Shift as="span" now={String(label.on)}>
                {label.on && settings?.layout !== 'side' && (
                  <IconButton
                    icon="tabs"
                    label={up ? 'Take out of the bar' : 'Show in the bar'}
                    aria-label={`${up ? 'Take out of the bar' : 'Show in the bar'}: ${label.name}`}
                    aria-pressed={up}
                    className="icon-button pin"
                    onClick={() => {
                      if (up)
                        return void saveSettings({ boxes: order.filter((one) => one !== key) })
                      const hidden = settings?.hidden ?? []
                      if (hidden.includes(key))
                        void saveSettings({ hidden: hidden.filter((one) => one !== key) })
                      move(key, DIVIDER)
                    }}
                  />
                )}
                <IconButton
                  icon="pencil"
                  label="Edit"
                  aria-label={`Edit ${label.name}`}
                  onClick={() => open(`label:${label.id}`)}
                />
                <Switch label={label.name} on={label.on} onChange={(on) => save(label, on)} />
              </Shift>
            </div>
          )
        })}
      </div>
      <div className="panel-foot">
        <p className="help">
          New mail gets its label by itself. Change one with <kbd>L</kbd> and Keni Mail remembers it
          for that sender.
        </p>
      </div>
    </>
  )
}

export function LabelPane({ label }: { label: Label | undefined }) {
  const [name, setName] = useState(label?.name ?? '')
  const [color, setColor] = useState<Color>(label?.color ?? 'blue')
  const [about, setAbout] = useState(label?.about ?? '')
  const ai = useApp((s) => s.settings?.ai)
  const clean = name.trim()
  const save = () => {
    if (!clean) return
    engine
      .saveLabel({ ...(label ? { id: label.id } : {}), name: clean, color, about, on: true })
      .then(() => {
        if (alone() && !label) toast(`Created ${clean}`)
        done('labels')
      }, fail)
  }
  return (
    <>
      <Head title={label ? label.name : 'New label'} back="labels" />
      <form
        className="panel-part padded"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Field label="Name">
          <input
            autoFocus={!label}
            maxLength={30}
            value={name}
            placeholder="Apartment"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="field colors">
          <span>Color</span>
          <span className="swatches" role="radiogroup" aria-label="Color">
            {(['', ...COLORS] as Color[]).map((one) => (
              <button
                key={one || 'none'}
                type="button"
                role="radio"
                aria-checked={one === color}
                aria-label={one || 'No color'}
                data-color={one || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setColor(one)}
              />
            ))}
          </span>
        </div>
        {!label?.kind && (
          <>
            <Field label={ai ? 'Mail about' : 'Words'}>
              <textarea
                className="grows"
                rows={1}
                maxLength={400}
                value={about}
                placeholder={ai ? 'Anything about my apartment' : 'rent, landlord, heating'}
                onChange={(event) => setAbout(event.target.value)}
              />
            </Field>
            <p className="help">
              {ai
                ? 'Describe it in your own words, or list words with commas.'
                : 'Mail with one of these words gets the label. Put commas between them.'}
            </p>
          </>
        )}
      </form>
      <div className="panel-foot">
        {label && !label.kind && (
          <button
            type="button"
            className="text-button danger"
            data-tip="The mail stays where it is"
            onClick={() => {
              const { view } = get()
              if (view.kind === 'label' && view.id === label.id)
                goView({ kind: 'category', category: 'important' })
              done('labels')
              void Promise.resolve(engine.removeLabel(label.id)).catch(fail)
            }}
          >
            Delete label
          </button>
        )}
        <button type="button" className="primary end" disabled={!clean} onClick={save}>
          {label ? 'Save' : 'Create'}
        </button>
      </div>
    </>
  )
}
