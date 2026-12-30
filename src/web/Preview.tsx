import { useEffect, useRef, useState } from 'react'
import { lookOf, type Look } from '../shared/files.ts'
import type { Attachment } from '../shared/types.ts'
import { bridge, engine } from './engine.ts'
import { size } from './format.ts'
import { Icon } from './icons.tsx'
import { useLeave } from './motion.tsx'
import { fail, set, toast, useApp } from './store.ts'
import { IconButton } from './ui.tsx'

type Shown = { look: Look; url: string; text: string; cut: boolean }

const TYPES: Record<string, string> = { svg: 'image/svg+xml', pdf: 'application/pdf' }

export async function saveFile(file: Attachment) {
  const path = await engine.saveAttachment(file.id, await bridge.downloads())
  toast('Saved to Downloads', { label: 'Show', run: () => bridge.reveal(path) })
}

/** Shows files on top of the mail. The other files of the mail are one key away. */
export const preview = (files: Attachment[], file: Attachment) => {
  const all = files.filter((one) => lookOf(one.name))
  set({ preview: { files: all, at: all.indexOf(file) } })
}

function View({ files, at }: { files: Attachment[]; at: number }) {
  const box = useRef<HTMLElement>(null)
  const file = files[at]
  const [shown, setShown] = useState<Shown | null>(null)
  const [near, setNear] = useState(false)
  useLeave(box)

  const close = () => set({ preview: null })
  const go = (by: number) => {
    const next = at + by
    if (files[next]) set({ preview: { files, at: next } })
  }

  // A click on a button takes the focus away, so the keys are heard everywhere.
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (!/^(Escape|ArrowLeft|ArrowRight)$/.test(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') close()
      else go(event.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', keys, true)
    return () => window.removeEventListener('keydown', keys, true)
  })

  useEffect(() => {
    const before = document.activeElement
    box.current?.focus()
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (!file) return
    let live = true
    let url = ''
    setShown(null)
    setNear(false)
    const look = lookOf(file.name)
    if (!look) return
    engine.preview(file.id).then(
      ({ data, text, cut }) => {
        if (!live) return
        const end = file.name.split('.').pop()?.toLowerCase() ?? ''
        if (data) url = URL.createObjectURL(new Blob([data], { type: TYPES[end] ?? file.type }))
        setShown({ look, url, text, cut })
      },
      (error) => {
        if (!live) return
        close()
        fail(error)
      },
    )
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [file?.id])

  if (!file) return null
  return (
    <section
      ref={box}
      className="preview"
      role="dialog"
      aria-modal
      aria-label={file.name}
      tabIndex={-1}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header>
        <IconButton icon="x" label="Close  Esc" onClick={close} />
        <Icon name={lookOf(file.name) === 'image' ? 'image' : 'file-text'} size={16} />
        <strong>{file.name}</strong>
        <small>{size(file.size)}</small>
        <span>
          {files.length > 1 && (
            <>
              <IconButton
                icon="arrow-left"
                label="Previous  ←"
                disabled={!at}
                onClick={() => go(-1)}
              />
              <small>
                {at + 1} of {files.length}
              </small>
              <IconButton
                icon="arrow-right"
                label="Next  →"
                disabled={at === files.length - 1}
                onClick={() => go(1)}
              />
              <i />
            </>
          )}
          <IconButton
            icon="arrow-down"
            label="Save to Downloads"
            onClick={() => void saveFile(file).catch(fail)}
          />
          <IconButton
            icon="window"
            label="Open in another app"
            onClick={() => void engine.openAttachment(file.id).catch(fail)}
          />
        </span>
      </header>
      <div
        className="preview-room"
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
      >
        {!shown ? (
          <span className="sheen">Opening</span>
        ) : shown.look === 'image' ? (
          <img
            key={shown.url}
            src={shown.url}
            alt={file.name}
            data-near={near || undefined}
            draggable={false}
            onClick={() => setNear(!near)}
            onError={() => {
              close()
              toast('This picture is damaged, or not a picture at all.')
            }}
          />
        ) : shown.look === 'pdf' ? (
          <iframe
            key={shown.url}
            title={file.name}
            src={`${shown.url}#toolbar=0&navpanes=0&view=FitH`}
          />
        ) : (
          <pre key={file.id}>
            {shown.text}
            {shown.cut && '\n\n…\nOnly the beginning is shown. Save the file to see all of it.'}
          </pre>
        )}
      </div>
    </section>
  )
}

export function Preview() {
  const it = useApp((s) => s.preview)
  return it ? <View files={it.files} at={it.at} /> : null
}
