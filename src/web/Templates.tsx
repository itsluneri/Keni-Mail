import { useState } from 'react'
import type { Template } from '../shared/types.ts'
import { Field } from './AddAccount.tsx'
import { compose } from './compose.ts'
import { engine } from './engine.ts'
import { filled } from './fill.ts'
import { Icon } from './icons.tsx'
import { Shift } from './motion.tsx'
import { done, Head, open } from './Panel.tsx'
import { fail, get, openPanel, toast, useApp } from './store.ts'
import { IconButton, Menu, Popover, type MenuItem } from './ui.tsx'

const plain = (html: string) => {
  const { body } = new DOMParser().parseFromString(
    html.replace(/<(br|\/div|\/p|\/li)\b/gi, ' $&'),
    'text/html',
  )
  return (body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** Gives the name back that isn’t taken, or the template that has it. */
const twinOf = (name: string) =>
  get().templates.find((one) => one.name.toLowerCase() === name.trim().toLowerCase())

export function TemplateMenu({
  anchor,
  empty,
  onPick,
  onSave,
  onClose,
}: {
  anchor: HTMLElement
  /** There is nothing to save yet. */
  empty: boolean
  onPick(template: Template): void
  onSave(): void
  onClose(): void
}) {
  const templates = useApp((s) => s.templates)
  const items: MenuItem[] = [
    { title: 'Templates' },
    ...templates.map((one) => ({ label: one.name, run: () => onPick(one) })),
    ...(templates.length ? ['line' as const] : []),
    { label: 'Save this as a template…', icon: 'plus', disabled: empty, run: onSave },
    ...(templates.length
      ? [
          {
            label: 'Edit templates…',
            icon: 'pencil' as const,
            run: () => openPanel('templates'),
          },
        ]
      : []),
  ]
  return <Menu anchor={anchor} onClose={onClose} items={items} />
}

export function SaveTemplate({
  anchor,
  first,
  subject,
  html,
  onClose,
}: {
  anchor: HTMLElement
  /** The template this mail started with. */
  first: string
  subject: string
  html: string
  onClose(): void
}) {
  const [name, setName] = useState(first || subject)
  const over = twinOf(name)
  const save = () => {
    if (!name.trim()) return
    Promise.resolve(engine.saveTemplate({ name, subject, html })).then(() => {
      toast(over ? 'Template changed' : 'Template saved', undefined, 2500)
      onClose()
    }, fail)
  }
  return (
    <Popover
      anchor={anchor}
      stay
      onClose={onClose}
      tray={
        <div className="signature-foot">
          <button
            type="button"
            className="text-button strong"
            disabled={!name.trim()}
            onClick={save}
          >
            {over ? `Replace “${over.name}”` : 'Save'}
          </button>
        </div>
      }
    >
      <form
        className="signature"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <p className="menu-title">Name of the template</p>
        <input
          autoFocus
          aria-label="Name of the template"
          value={name}
          maxLength={80}
          placeholder="Thank you"
          onFocus={(event) => event.target.select()}
          onChange={(event) => setName(event.target.value)}
        />
        <p className="help">Write {'{name}'} in the text and it becomes their first name.</p>
      </form>
    </Popover>
  )
}

export function TemplatesPane() {
  const templates = useApp((s) => s.templates)
  return (
    <>
      <Head title="Templates" back="mail">
        <button
          type="button"
          className="text-button end"
          onClick={() => {
            compose()
            toast('Write it, then save it with the template button next to Send.', undefined, 6000)
          }}
        >
          <Icon name="plus" size={14} />
          New
        </button>
      </Head>
      {templates.length ? (
        <Shift className="panel-part box-list" now={templates.map((one) => one.id).join()}>
          {templates.map((one) => (
            <div key={one.id} className="setting box-row label-row rule-row">
              <button
                type="button"
                className="label-open"
                onClick={() => open(`template:${one.id}`)}
              >
                <span>
                  {one.name}
                  <em>{plain(one.html) || one.subject}</em>
                </span>
              </button>
              <span>
                <IconButton
                  icon="pencil"
                  label="Edit"
                  aria-label={`Edit ${one.name}`}
                  onClick={() => open(`template:${one.id}`)}
                />
              </span>
            </div>
          ))}
        </Shift>
      ) : (
        <div className="panel-part padded">
          <p className="help">Text you send often. Write it once, then add it with two clicks.</p>
        </div>
      )}
    </>
  )
}

export function TemplatePane({ template }: { template: Template }) {
  const [name, setName] = useState(template.name)
  const [subject, setSubject] = useState(template.subject)
  const save = () => {
    if (!name.trim()) return
    Promise.resolve(engine.saveTemplate({ ...template, name, subject })).then(
      () => done('templates'),
      fail,
    )
  }
  return (
    <>
      <Head title="Template" back="templates" />
      <form
        className="panel-part padded"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Field label="Name">
          <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Subject">
          <input
            value={subject}
            placeholder="Leaves the subject alone"
            onChange={(event) => setSubject(event.target.value)}
          />
        </Field>
        <Field label="Text">
          <p className="template-text">{plain(template.html)}</p>
        </Field>
        <p className="help">
          To change the text, use it in a new message and save that under the same name.
        </p>
        <button type="submit" hidden />
      </form>
      <div className="panel-foot">
        <button
          type="button"
          className="text-button danger"
          onClick={() => {
            done('templates')
            void Promise.resolve(engine.removeTemplate(template.id)).catch(fail)
          }}
        >
          Delete
        </button>
        <button
          type="button"
          className="text-button end"
          onClick={() => {
            const { html, subject: about } = filled(template, undefined)
            compose({ subject: about, html, template: template.name })
          }}
        >
          Use it
        </button>
        <button type="button" className="primary" disabled={!name.trim()} onClick={save}>
          Save
        </button>
      </div>
    </>
  )
}
