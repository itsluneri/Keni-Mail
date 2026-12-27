import { useEffect, useRef, useState } from 'react'
import { Avatar } from './Avatar.tsx'
import { Icon } from './icons.tsx'
import { useLeave } from './motion.tsx'
import { act, dropNews, openThread, useApp, type News } from './store.ts'
import { IconButton } from './ui.tsx'

const STAY = 7000

function Card({ note }: { note: News }) {
  const box = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState(false)
  useLeave(box, { pinned: true })
  const close = () => dropNews(note.key)
  useEffect(() => {
    if (held) return
    const timer = setTimeout(close, STAY)
    return () => clearTimeout(timer)
  }, [held])
  const open = () => {
    close()
    if (note.threadId) void openThread(note.threadId, note.accountId)
  }
  return (
    <div
      ref={box}
      className="news"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      <button type="button" className="news-open" onClick={open}>
        <span className="news-face">
          {note.logo ? (
            <Avatar site={note.logo} size={32}>
              <Icon name="mail" size={18} />
            </Avatar>
          ) : (
            <Icon name="mail" size={18} />
          )}
        </span>
        <span className="news-text">
          <strong>{note.title}</strong>
          <b>{note.body}</b>
          {note.snippet && <small>{note.snippet}</small>}
        </span>
      </button>
      <span className="news-tools">
        {note.threadId && (
          <IconButton
            icon="archive"
            label="Archive"
            onClick={() => {
              close()
              void act('archive', [note.threadId])
            }}
          />
        )}
        <IconButton icon="x" label="Close" onClick={close} />
      </span>
    </div>
  )
}

export function NewsStack() {
  const news = useApp((s) => s.news)
  return (
    <div className="news-stack" role="status">
      {news.map((note) => (
        <Card key={note.key} note={note} />
      ))}
    </div>
  )
}
