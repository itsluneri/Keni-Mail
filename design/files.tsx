import './files.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import { endOf, isPage, lookOf, opens, runs } from '../src/shared/files.ts'
import type { Attachment } from '../src/shared/types.ts'
import { Roll } from './bar.tsx'
import { enter } from './find-motion.ts'
import type { Said } from './list.tsx'
import { FADE, LATE, MOVE, still } from './motion.ts'
import { Sign, type SignName } from './signs.tsx'
import { source } from './source.ts'

/** Where the bytes of a file are. A real one has to be fetched first. */
function useFile(file: Attachment) {
  const got = useMemo(() => source.file(file), [file.id])
  const [late, setLate] = useState<{ id: number; url: string }>()
  useEffect(() => {
    if (typeof got === 'string') return
    let live = true
    got.then(
      (url) => live && setLate({ id: file.id, url }),
      () => {},
    )
    return () => {
      live = false
    }
  }, [got])
  return typeof got === 'string' ? got : late?.id === file.id ? late.url : undefined
}
const Picture = ({ file, ...more }: { file: Attachment } & ComponentProps<'img'>) => (
  <img src={useFile(file) || undefined} alt="" decoding="async" draggable={false} {...more} />
)
const Page = ({ file }: { file: Attachment }) => (
  <iframe
    title={file.name}
    src={`${useFile(file) ?? 'about:blank'}#toolbar=0&navpanes=0&view=FitH`}
  />
)

export const sizeOf = (bytes: number) =>
  bytes < 1000
    ? `${bytes} B`
    : bytes < 1_000_000
      ? `${Math.round(bytes / 1000)} KB`
      : `${(bytes / 1_000_000).toFixed(1)} MB`

/** Icon and color say what a file is before one reads its name. */
const KINDS: [ends: RegExp, icon: SignName, color: string][] = [
  [/^pdf$/, 'file-text', 'red'],
  [/^(jpe?g|png|gif|webp|avif|heic|svg|bmp|tiff?)$/, 'image', 'blue'],
  [/^(mp4|m4v|mov|webm|mkv|avi)$/, 'film', 'purple'],
  [/^(mp3|m4a|aac|wav|flac|ogg|opus)$/, 'music', 'pink'],
  [/^(xlsx?|csv|tsv|ods|numbers)$/, 'grid', 'green'],
  [/^(docx?|odt|pages|rtf)$/, 'file-text', 'blue'],
  [/^(pptx?|odp|key)$/, 'file-text', 'orange'],
  [/^(zip|rar|7z|gz|tar)$/, 'briefcase', 'yellow'],
  [/^(ics|vcf)$/, 'calendar', 'purple'],
  [/^(txt|md|log|json|xml)$/, 'file-text', ''],
]
export function looksLike(name: string): { icon: SignName; color: string } {
  if (runs(name) || isPage(name)) return { icon: 'shield-alert', color: 'red' }
  const [, icon, color] = KINDS.find(([ends]) => ends.test(endOf(name))) ?? []
  return { icon: icon ?? 'file', color: color ?? '' }
}

/** What hangs on a mail lies on the gray base below it: pictures as pictures, everything else by name. */
export function Files(props: {
  files: Attachment[]
  /** The mail isn't safe. Then nothing is drawn, and opening asks first. */
  wary: boolean
  say: (said: Said) => void
}) {
  const { files, wary, say } = props
  const [open, setOpen] = useState<Attachment>()
  const isPicture = (file: Attachment) => !wary && lookOf(file.name) === 'image'
  const pictures = files.filter(isPicture)
  const others = files.filter((file) => !isPicture(file))
  const seen = files.filter((file) => lookOf(file.name) && source.shows(file))
  const all = files.reduce((sum, file) => sum + file.size, 0)

  const fails = (error: Error) => say({ text: error.message, icon: 'help' })
  const start = (file: Attachment) => {
    const show = () => {
      if (!seen.includes(file)) return source.openFile(file)
      // It grows out of its place, so what is in it has to be here.
      const got = source.file(file)
      if (typeof got === 'string') setOpen(file)
      else got.then(() => setOpen(file), fails)
    }
    const end = endOf(file.name)
    if (runs(file.name) || !(lookOf(file.name) || opens(file.name)))
      say({
        text: runs(file.name)
          ? `.${end} files can run on your computer, so Keni Mail doesn’t open them`
          : `Keni Mail doesn’t open .${end} files itself`,
        icon: 'shield-alert',
        label: 'Save anyway',
        run: () => source.save([file]),
      })
    else if (wary)
      say({
        text: 'Open it only if you expected it',
        icon: 'shield-alert',
        label: 'Open anyway',
        run: show,
      })
    else show()
  }

  return (
    <div className="files" aria-label="Files">
      {files.length > 1 && (
        <header>
          <b>{files.length} files</b>
          <small>{sizeOf(all)}</small>
          {!wary && (
            <button type="button" className="tab" onClick={() => source.save(files)}>
              <Sign name="save" size={16} />
              Save all
            </button>
          )}
        </header>
      )}
      {pictures.length > 0 && (
        <div className="shots" data-few={pictures.length < 4 || undefined}>
          {pictures.map((file) => (
            <div key={file.id} className="shot">
              <button
                type="button"
                data-file={file.id}
                aria-label={`Open ${file.name}`}
                onClick={() => start(file)}
              >
                <Picture file={file} />
              </button>
              <button
                type="button"
                className="tab only-icon"
                data-tip={`Save ${file.name}`}
                aria-label={`Save ${file.name}`}
                onClick={() => source.save([file])}
              >
                <Sign name="save" size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <div className="file-cards">
          {others.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              open={() => start(file)}
              save={() => (wary || runs(file.name) ? start(file) : source.save([file]))}
            />
          ))}
        </div>
      )}
      {open && <Viewer files={seen} first={open} gone={() => setOpen(undefined)} />}
    </div>
  )
}

function FileCard(props: { file: Attachment; open: () => void; save: () => void }) {
  const { file } = props
  const { icon, color } = looksLike(file.name)
  const end = endOf(file.name)
  const bad = runs(file.name)
  // A program that wants to look like a document.
  const lies = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|txt)\.\w+$/i.exec(file.name)?.[1]
  return (
    <div className="file-card" data-bad={bad || undefined}>
      <button type="button" className="file-open" data-file={file.id} onClick={props.open}>
        <span className="file-look" data-color={color}>
          <Sign name={icon} size={18} />
        </span>
        <span className="file-name">
          {/* The end of a name says what it is, so that never gets cut off. */}
          <b>
            <span>{end ? file.name.slice(0, -end.length - 1) : file.name}</span>
            {end && `.${end}`}
          </b>
          <small>
            {bad
              ? lies
                ? `A program, not a ${lies.toUpperCase()}`
                : 'A program'
              : sizeOf(file.size)}
          </small>
        </span>
      </button>
      {!bad && (
        <button
          type="button"
          className="tab only-icon"
          data-tip="Save"
          aria-label={`Save ${file.name}`}
          onClick={props.save}
        >
          <Sign name="save" size={16} />
        </button>
      )}
    </div>
  )
}

/** As it stands there in the end, with room around it for its shadow. */
const FULL = { translate: '0 0', scale: 1, clipPath: 'inset(-60px round 16px)' }

/** One file, as big as the window allows. It grows out of its place in the mail, and goes back there. */
function Viewer(props: { files: Attachment[]; first: Attachment; gone: () => void }) {
  const { files } = props
  const [file, setFile] = useState(props.first)
  const [near, setNear] = useState(false)
  // The bar can't be seen from here, so the button says it itself.
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (!saved) return
    const over = setTimeout(() => setSaved(false), 1600)
    return () => clearTimeout(over)
  }, [saved])
  const box = useRef<HTMLDialogElement>(null)
  const way = useRef<'on' | 'back'>(undefined)
  const leaving = useRef(false)
  const nth = files.indexOf(file)
  const picture = lookOf(file.name) === 'image'
  const { icon } = looksLike(file.name)

  const what = () => box.current!.querySelector<HTMLElement>('.viewer-what')!
  /** How it looks in its place in the mail, if one can see that: as the small picture, or as the sign on a card. */
  const small = () => {
    const place = document
      .querySelector(
        `.letter :is(.shot > [data-file="${file.id}"], [data-file="${file.id}"] > .file-look)`,
      )
      ?.getBoundingClientRect()
    if (!place?.width || place.bottom < 60 || place.top > innerHeight) return undefined
    const now = what().getBoundingClientRect()
    const scale = Math.max(place.width / now.width, place.height / now.height)
    // It fills that place, and what would stick out is cut off.
    const x = (now.width - place.width / scale) / 2
    const y = (now.height - place.height / scale) / 2
    return {
      translate: `${place.left + place.width / 2 - now.left - now.width / 2}px ${place.top + place.height / 2 - now.top - now.height / 2}px`,
      scale,
      clipPath: `inset(${y}px ${x}px round ${14 / scale}px)`,
    }
  }

  useLayoutEffect(() => {
    const dialog = box.current!
    dialog.showModal()
    dialog.focus()
    if (!still()) {
      const start = small()
      what().animate(start ? [start, FULL] : { scale: [0.96, 1] }, MOVE)
      if (!start || !picture) what().animate({ opacity: [0, 1] }, FADE)
    }
    return () => dialog.close()
  }, [])
  useLayoutEffect(() => {
    if (way.current) enter(what(), way.current)
  }, [file])
  // One click shows every pixel of it, and the next one all of it again.
  const seen = useRef<{ was: DOMRect; x: number; y: number }>(undefined)
  const zoom = (e: { clientX: number; clientY: number }) => {
    const was = what().getBoundingClientRect()
    const [x, y] = [(e.clientX - was.left) / was.width, (e.clientY - was.top) / was.height]
    seen.current = { was, x, y }
    setNear(!near)
  }
  useLayoutEffect(() => {
    if (!seen.current) return
    const { was, x: right, y: down } = seen.current
    seen.current = undefined
    // What was clicked comes to the middle.
    const [it, room] = [what(), what().parentElement!]
    room.scrollTo(
      right * it.offsetWidth - room.clientWidth / 2,
      down * it.offsetHeight - room.clientHeight / 2,
    )
    if (still()) return
    const now = it.getBoundingClientRect()
    const x = was.left + was.width / 2 - now.left - now.width / 2
    const y = was.top + was.height / 2 - now.top - now.height / 2
    what().animate({ translate: [`${x}px ${y}px`, '0 0'], scale: [was.width / now.width, 1] }, MOVE)
  }, [near])
  // The next ones are ready before one asks for them.
  useEffect(() => {
    for (const one of [files[nth + 1], files[nth - 1]])
      if (one && lookOf(one.name) === 'image') void source.file(one)
  }, [nth])

  const close = () => {
    if (leaving.current) return
    leaving.current = true
    if (still()) return props.gone()
    box.current!.dataset.gone = ''
    const it = what()
    // Somebody can close it while it still opens. Then it goes back from where it is.
    const { opacity, translate, scale, clipPath } = getComputedStyle(it)
    const now = clipPath === 'none' ? { ...FULL, translate, scale } : { translate, scale, clipPath }
    for (const run of it.getAnimations()) run.cancel()
    const end = near ? undefined : small()
    const last = { fill: 'forwards' } as const
    it.animate(end ? [now, end] : { translate: [translate, translate], scale: [scale, '0.96'] }, {
      ...(end ? MOVE : FADE),
      ...last,
    }).onfinish = props.gone
    if (!end || !picture)
      it.animate({ opacity: [opacity, '0'] }, { ...(end ? LATE : FADE), fill: 'both' })
    // The next picture may still be coming in. It goes on with that on its way back.
    else if (opacity !== '1') it.animate({ opacity: [opacity, '1'] }, FADE)
  }
  const go = (to: number) => {
    const next = files[to]
    if (!next || next === file) return
    way.current = to > nth ? 'on' : 'back'
    setNear(false)
    setFile(next)
  }

  return (
    <dialog
      ref={box}
      className="viewer"
      tabIndex={-1}
      aria-label={file.name}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
        if (by) go(nth + by)
      }}
      onClick={(e) => {
        if (!(e.target as Element).closest('button, .viewer-what')) close()
      }}
    >
      <header>
        <Sign name={icon} size={16} />
        <b>{file.name}</b>
        <small>{sizeOf(file.size)}</small>
        <span className="grow" />
        {files.length > 1 && (
          <>
            <button
              type="button"
              className="tab only-icon"
              aria-label="Previous"
              disabled={nth === 0}
              onClick={() => go(nth - 1)}
            >
              <Sign name="left" />
            </button>
            <small className="viewer-nth">
              <Roll n={nth + 1} /> of {files.length}
            </small>
            <button
              type="button"
              className="tab only-icon"
              aria-label="Next"
              disabled={nth === files.length - 1}
              onClick={() => go(nth + 1)}
            >
              <Sign name="right" />
            </button>
            <span className="divider" />
          </>
        )}
        <button
          type="button"
          className="tab only-icon"
          aria-label={saved ? 'Saved' : 'Save'}
          data-done={saved || undefined}
          onClick={() => {
            source.save([file])
            setSaved(true)
          }}
        >
          <Sign name={saved ? 'check' : 'save'} />
        </button>
        <button
          type="button"
          className="tab only-icon"
          aria-label="Open in another app"
          onClick={() => source.openFile(file)}
        >
          <Sign name="window" />
        </button>
        <button type="button" className="tab only-icon" aria-label="Close" onClick={close}>
          <Sign name="close" />
        </button>
      </header>
      <div className="viewer-room" data-near={near || undefined}>
        {picture ? (
          <Picture
            key={file.id}
            file={file}
            className="viewer-what"
            alt={file.name}
            onClick={zoom}
          />
        ) : (
          <div key={file.id} className="viewer-what viewer-paper">
            <Page file={file} />
          </div>
        )}
      </div>
      {files.length > 1 && files.every((one) => lookOf(one.name) === 'image') && (
        <nav aria-label="All pictures">
          {files.map((one, n) => (
            <button
              key={one.id}
              type="button"
              aria-label={one.name}
              aria-current={one === file || undefined}
              onClick={() => go(n)}
            >
              <Picture file={one} />
            </button>
          ))}
        </nav>
      )}
    </dialog>
  )
}
